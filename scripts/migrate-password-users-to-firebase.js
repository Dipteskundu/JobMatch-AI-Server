import "../config/dotenv.js";
import { connectDB, getDB, resetDBConnection } from "../config/db.js";
import { getFirebaseAdminAuth } from "../services/firebaseAdmin.js";

const applyChanges = process.argv.includes("--apply");
const finalizeChanges = process.argv.includes("--finalize");
const batchSize = 1000;

if (applyChanges && finalizeChanges) {
  throw new Error("Choose either --apply or --finalize, not both.");
}

function showHelp() {
  console.log("Usage: npm run migrate:firebase-auth [-- --apply]");
  console.log("Without --apply this performs a read-only dry run.");
  console.log("Use --finalize after frontend cutover to remove legacy MongoDB password hashes.");
}

if (process.argv.includes("--help") || process.argv.includes("-h")) {
  showHelp();
} else {
  await runMigration();
}

async function listAllFirebaseUsers(auth) {
  const users = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

async function runMigration() {
  let summary = {
    mode: applyChanges ? "apply" : finalizeChanges ? "finalize" : "dry-run",
    mongoPasswordUsers: 0,
    imported: 0,
    alreadyLinked: 0,
    linkedByStableUid: 0,
    finalized: 0,
    conflicts: 0,
    importFailures: 0,
  };

  try {
    const auth = getFirebaseAdminAuth();
    await connectDB();
    const collection = getDB().collection("users");
    const mongoUsers = await collection
      .find({ email: { $type: "string" }, password: { $type: "string" } })
      .toArray();
    summary.mongoPasswordUsers = mongoUsers.length;

    const firebaseUsers = await listAllFirebaseUsers(auth);
    const byUid = new Map(firebaseUsers.map((user) => [user.uid, user]));
    const byEmail = new Map(
      firebaseUsers
        .filter((user) => user.email)
        .map((user) => [user.email.trim().toLowerCase(), user]),
    );

    const toImport = [];
    const safeLinks = [];

    for (const mongoUser of mongoUsers) {
      const email = mongoUser.email.trim().toLowerCase();
      const appUid = mongoUser.firebaseUid || String(mongoUser._id);

      if (mongoUser.firebaseAuthUid) {
        const linkedFirebaseUser = byUid.get(mongoUser.firebaseAuthUid);
        if (linkedFirebaseUser?.email?.trim().toLowerCase() === email) {
          summary.alreadyLinked += 1;
          continue;
        }
        summary.conflicts += 1;
        console.error("Conflict: existing Firebase UID is missing or has a different email.");
        continue;
      }

      const existingByUid = byUid.get(appUid);
      if (existingByUid) {
        if (existingByUid.email?.trim().toLowerCase() === email) {
          summary.linkedByStableUid += 1;
          safeLinks.push({ mongoUser, appUid });
        } else {
          summary.conflicts += 1;
          console.error("Conflict: app UID is already used by a different Firebase email.");
        }
        continue;
      }

      if (byEmail.has(email)) {
        summary.conflicts += 1;
        console.error("Conflict: email already belongs to a different Firebase UID.");
        continue;
      }

      toImport.push({
        mongoUser,
        appUid,
        record: {
          uid: appUid,
          email,
          displayName: mongoUser.displayName || undefined,
          emailVerified: Boolean(mongoUser.emailVerified),
          passwordHash: Buffer.from(mongoUser.password, "utf8"),
        },
      });
    }

    if (finalizeChanges) {
      const unresolved = mongoUsers.filter((mongoUser) => {
        const linkedUser = mongoUser.firebaseAuthUid && byUid.get(mongoUser.firebaseAuthUid);
        return linkedUser?.email?.trim().toLowerCase() !== mongoUser.email.trim().toLowerCase();
      });
      if (unresolved.length) {
        summary.conflicts = Math.max(summary.conflicts, unresolved.length);
        console.error("Finalization stopped: one or more MongoDB password users are not linked to a matching Firebase account.");
        console.log(JSON.stringify(summary, null, 2));
        process.exitCode = 1;
        return;
      }

      for (const mongoUser of mongoUsers) {
        await collection.updateOne({ _id: mongoUser._id }, { $unset: { password: "" } });
        summary.finalized += 1;
      }
      console.log(JSON.stringify(summary, null, 2));
      return;
    }

    if (!applyChanges) {
      summary.imported = toImport.length;
      console.log(JSON.stringify(summary, null, 2));
      return;
    }

    for (const { mongoUser, appUid } of safeLinks) {
      await persistFirebaseLink(collection, mongoUser, appUid, false);
    }

    for (let offset = 0; offset < toImport.length; offset += batchSize) {
      const batch = toImport.slice(offset, offset + batchSize);
      const result = await auth.importUsers(
        batch.map(({ record }) => record),
        { hash: { algorithm: "BCRYPT" } },
      );
      const failedIndexes = new Set((result.errors || []).map(({ index }) => index));

      for (let index = 0; index < batch.length; index += 1) {
        if (failedIndexes.has(index)) continue;
        const { mongoUser, appUid } = batch[index];
        await persistFirebaseLink(collection, mongoUser, appUid, true);
        summary.imported += 1;
      }
      summary.importFailures += failedIndexes.size;
      if (failedIndexes.size) {
        console.error(`Firebase rejected ${failedIndexes.size} user(s) in import batch ${Math.floor(offset / batchSize) + 1}.`);
      }
    }

    console.log(JSON.stringify(summary, null, 2));
    if (summary.conflicts || summary.importFailures) process.exitCode = 1;
  } finally {
    await resetDBConnection().catch(() => {});
  }
}

async function persistFirebaseLink(collection, mongoUser, appUid, importedPassword) {
  const update = {
    $set: { firebaseUid: appUid, firebaseAuthUid: appUid },
  };
  if (importedPassword) {
    update.$addToSet = { authProviders: "password" };
  }
  await collection.updateOne({ _id: mongoUser._id }, update);
}
