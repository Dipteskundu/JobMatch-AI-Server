import assert from "node:assert/strict";
import test from "node:test";
import {
  getFirebasePasswordIdentity,
  getFirebaseSocialIdentity,
  verifyFirebaseIdToken,
} from "../services/firebaseAuth.js";

test("verifies an ID token with Firebase and returns the provider profile", async () => {
  let request;
  const user = { localId: "firebase-user-1", email: "person@example.com" };
  const result = await verifyFirebaseIdToken("id-token", "web-key", async (url, options) => {
    request = { url, options };
    return { ok: true, json: async () => ({ users: [user] }) };
  });

  assert.equal(result, user);
  assert.match(request.url, /identitytoolkit\.googleapis\.com\/v1\/accounts:lookup/);
  assert.equal(request.options.method, "POST");
  assert.deepEqual(JSON.parse(request.options.body), { idToken: "id-token" });
});

test("rejects invalid Firebase tokens and malformed responses", async () => {
  const invalidResponse = await verifyFirebaseIdToken("bad", "web-key", async () => ({
    ok: false,
    json: async () => ({ error: { message: "INVALID_ID_TOKEN" } }),
  }));
  const malformedResponse = await verifyFirebaseIdToken("bad", "web-key", async () => ({
    ok: true,
    json: async () => { throw new Error("invalid json"); },
  }));

  assert.equal(invalidResponse, null);
  assert.equal(malformedResponse, null);
});

test("accepts only Google and GitHub identities and normalizes email", () => {
  const identity = getFirebaseSocialIdentity({
    email: "  Person@Example.com ",
    emailVerified: true,
    providerUserInfo: [{ providerId: "github.com", rawId: "github-42" }],
  });

  assert.equal(identity.providerId, "github.com");
  assert.equal(identity.providerUid, "github-42");
  assert.equal(identity.email, "person@example.com");
  assert.equal(identity.emailVerified, true);
  assert.equal(getFirebaseSocialIdentity({ providerUserInfo: [{ providerId: "password" }] }), null);
  assert.equal(getFirebaseSocialIdentity({ providerUserInfo: [{ providerId: "google.com" }] }), null);
});

test("accepts Firebase email/password identities and normalizes email", () => {
  const identity = getFirebasePasswordIdentity({
    email: "  Person@Example.com ",
    emailVerified: false,
    providerUserInfo: [{ providerId: "password" }],
  });

  assert.deepEqual(identity, {
    email: "person@example.com",
    providerId: "password",
    emailVerified: false,
  });
  assert.equal(getFirebasePasswordIdentity({ email: "person@example.com" }), null);
});

test("Firebase password tokens exchange into the existing app session and create profiles", async () => {
  const { ObjectId } = await import("mongodb");
  const existingUser = {
    _id: new ObjectId(),
    email: "existing@example.com",
    firebaseUid: "app-existing-id",
    firebaseAuthUid: "firebase-existing-id",
    authProviders: ["password"],
    role: "candidate",
    displayName: "Existing Candidate",
  };
  const legacyUser = {
    _id: new ObjectId(),
    email: "legacy@example.com",
    firebaseUid: "app-legacy-id",
    password: "$2b$10$legacy-hash",
    role: "candidate",
  };
  const records = [existingUser, legacyUser];
  const collections = new Map();

  function getCollection(name) {
    if (collections.has(name)) return collections.get(name);
    const collection = {
      async findOne(query) {
        return records.find((record) =>
          Object.entries(query).every(([key, value]) => String(record[key]) === String(value)),
        ) || null;
      },
      async updateOne(query, update) {
        const record = records.find((entry) =>
          Object.entries(query).every(([key, value]) => String(entry[key]) === String(value)),
        );
        if (!record) return { matchedCount: 0 };
        Object.assign(record, update.$set || {});
        for (const [key, value] of Object.entries(update.$addToSet || {})) {
          record[key] ||= [];
          if (!record[key].includes(value)) record[key].push(value);
        }
        return { matchedCount: 1 };
      },
      async insertOne(document) {
        const insertedId = document._id || new ObjectId();
        records.push({ ...document, _id: insertedId });
        return { insertedId };
      },
      async createIndex() {
        return "test-index";
      },
    };
    collections.set(name, collection);
    return collection;
  }

  globalThis.__mongoCache = {
    client: null,
    db: { collection: getCollection },
    promise: null,
    lastError: null,
  };
  process.env.VERCEL = "1";
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/jobmatch-auth-test";
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "test-web-key";
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "test-project";

  const { default: app } = await import("../server/app.js");
  const server = await new Promise((resolve) => {
    const running = app.listen(0, "127.0.0.1", () => resolve(running));
  });
  const originalFetch = globalThis.fetch;
  const originalLegacyFlag = process.env.ALLOW_LEGACY_PASSWORD_AUTH;
  globalThis.fetch = async (input, options) => {
    const url = String(input);
    if (!url.includes("identitytoolkit.googleapis.com/v1/accounts:lookup")) {
      return originalFetch(input, options);
    }
    const { idToken } = JSON.parse(options.body);
    const user = idToken === "existing-token"
      ? {
          localId: "firebase-existing-id",
          email: "existing@example.com",
          providerUserInfo: [{ providerId: "password", email: "existing@example.com" }],
        }
      : idToken === "legacy-token"
        ? {
            localId: "firebase-legacy-id",
            email: "legacy@example.com",
            providerUserInfo: [{ providerId: "password", email: "legacy@example.com" }],
          }
        : {
          localId: "firebase-new-id",
          email: "new@example.com",
          displayName: "New Recruiter",
          providerUserInfo: [{ providerId: "password", email: "new@example.com" }],
        };
    return new Response(JSON.stringify({ users: [user] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  try {
    const baseUrl = `http://127.0.0.1:${server.address().port}/api/auth/firebase`;
    const existingResponse = await originalFetch(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: "existing-token" }),
    });
    const existingBody = await existingResponse.json();
    assert.equal(existingResponse.status, 200, JSON.stringify(existingBody));
    assert.equal(existingBody.user.uid, "app-existing-id");
    assert.equal(existingBody.success, true);

    const legacyResponse = await originalFetch(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: "legacy-token" }),
    });
    assert.equal(legacyResponse.status, 409);
    assert.equal(legacyUser.firebaseAuthUid, undefined);

    const newResponse = await originalFetch(baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idToken: "new-token",
        profile: { role: "recruiter", displayName: "New Recruiter" },
      }),
    });
    const newBody = await newResponse.json();
    assert.equal(newResponse.status, 201);
    assert.equal(newBody.user.email, "new@example.com");
    assert.equal(newBody.user.role, "recruiter");
    assert.equal(records.find((record) => record.email === "new@example.com").firebaseAuthUid, "firebase-new-id");

    process.env.ALLOW_LEGACY_PASSWORD_AUTH = "false";
    const legacyLoginResponse = await originalFetch(`http://127.0.0.1:${server.address().port}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "existing@example.com", password: "old-password" }),
    });
    assert.equal(legacyLoginResponse.status, 410);
  } finally {
    if (originalLegacyFlag === undefined) delete process.env.ALLOW_LEGACY_PASSWORD_AUTH;
    else process.env.ALLOW_LEGACY_PASSWORD_AUTH = originalLegacyFlag;
    globalThis.fetch = originalFetch;
    await new Promise((resolve) => server.close(resolve));
  }
});
