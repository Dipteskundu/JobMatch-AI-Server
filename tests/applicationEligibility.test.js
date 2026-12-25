import assert from "node:assert/strict";
import express from "express";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import test from "node:test";

const jwtSecret = "application-eligibility-test-secret";
const jobId = new ObjectId();
const applications = [];
const job = {
  _id: jobId,
  title: "Frontend Developer",
  company: "Acme",
  skills: ["React"],
  niceToHaveSkills: [],
};
const users = new Map([
  [
    "candidate-verified",
    {
      firebaseUid: "candidate-verified",
      email: "candidate@example.test",
      role: "candidate",
      skills: ["React"],
      verifiedSkills: ["react"],
      isSkillVerified: true,
      isCommunicationVerified: false,
    },
  ],
  [
    "candidate-unverified",
    {
      firebaseUid: "candidate-unverified",
      email: "unverified@example.test",
      role: "candidate",
      skills: ["React"],
      verifiedSkills: [],
      isSkillVerified: false,
      isCommunicationVerified: false,
    },
  ],
  [
    "admin-user",
    {
      firebaseUid: "admin-user",
      email: "admin@example.test",
      role: "admin",
      skills: ["React"],
      isSkillVerified: true,
    },
  ],
  [
    "recruiter-user",
    {
      firebaseUid: "recruiter-user",
      email: "recruiter@example.test",
      role: "recruiter",
    },
  ],
]);

const database = {
  collection(name) {
    return {
      async createIndex() {
        return "index";
      },
      async findOne(query) {
        if (name === "users") {
          if (query.firebaseUid) return users.get(query.firebaseUid) || null;
          return null;
        }
        if (name === "find_jobs" && String(query._id) === String(jobId)) {
          return job;
        }
        return null;
      },
      async insertOne(document) {
        if (name === "applications") applications.push(document);
        return { insertedId: new ObjectId() };
      },
      async updateOne() {
        return { matchedCount: 1 };
      },
    };
  },
};

process.env.VERCEL = "1";
process.env.JWT_SECRET = jwtSecret;
process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/application-eligibility-test";
process.env.MONGO_DB_NAME = "application-eligibility-test";
globalThis.__mongoCache = {
  client: null,
  db: database,
  promise: null,
  lastError: null,
};

const { default: app } = await import("../server/app.js");

function authorization(uid) {
  const token = jwt.sign({ uid, role: "candidate" }, jwtSecret);
  return { Authorization: `Bearer ${token}` };
}

test("application eligibility and fit-score access follow the authenticated candidate", async (t) => {
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const send = async (path, { uid, method = "GET", body } = {}) => {
    const headers = uid ? authorization(uid) : {};
    if (body) headers["Content-Type"] = "application/json";
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { response, data: await response.json() };
  };

  await t.test("requires authentication and denies admin fit-score access", async () => {
    const unauthenticated = await send(`/api/jobs/${jobId}/fit?uid=candidate-verified`);
    assert.equal(unauthenticated.response.status, 401);

    const admin = await send(`/api/jobs/${jobId}/fit?uid=candidate-verified`, {
      uid: "admin-user",
    });
    assert.equal(admin.response.status, 403);
  });

  await t.test("allows a candidate to see only their own fit score", async () => {
    const mismatch = await send(`/api/jobs/${jobId}/fit?uid=candidate-unverified`, {
      uid: "candidate-verified",
    });
    assert.equal(mismatch.response.status, 403);

    const ownScore = await send(`/api/jobs/${jobId}/fit?uid=candidate-verified`, {
      uid: "candidate-verified",
    });
    assert.equal(ownScore.response.status, 200);
    assert.equal(ownScore.data.data.matchScore, 100);
  });

  await t.test("allows skill-verified candidates without communication verification", async () => {
    const result = await send(`/api/jobs/${jobId}/pre-apply-check`, {
      uid: "candidate-verified",
      method: "POST",
      body: { uid: "candidate-verified" },
    });
    assert.equal(result.response.status, 200);
    assert.equal(result.data.allowed, true);

    const wrongIdentity = await send(`/api/jobs/${jobId}/pre-apply-check`, {
      uid: "candidate-verified",
      method: "POST",
      body: { uid: "admin-user" },
    });
    assert.equal(wrongIdentity.response.status, 403);

    const unverified = await send(`/api/jobs/${jobId}/pre-apply-check`, {
      uid: "candidate-unverified",
      method: "POST",
      body: { uid: "candidate-unverified" },
    });
    assert.equal(unverified.response.status, 200);
    assert.equal(unverified.data.allowed, false);
    assert.equal(unverified.data.reason, "skill_not_verified");
  });

  await t.test("blocks non-candidates and unverified direct submissions", async () => {
    const adminPreApply = await send(`/api/jobs/${jobId}/pre-apply-check`, {
      uid: "admin-user",
      method: "POST",
      body: { uid: "admin-user" },
    });
    assert.equal(adminPreApply.response.status, 403);

    const admin = await send(`/api/jobs/${jobId}/apply`, {
      uid: "admin-user",
      method: "POST",
      body: { uid: "admin-user", email: "admin@example.test" },
    });
    assert.equal(admin.response.status, 403);

    const recruiter = await send(`/api/jobs/${jobId}/apply`, {
      uid: "recruiter-user",
      method: "POST",
      body: { uid: "recruiter-user", email: "recruiter@example.test" },
    });
    assert.equal(recruiter.response.status, 403);

    const unverified = await send(`/api/jobs/${jobId}/apply`, {
      uid: "candidate-unverified",
      method: "POST",
      body: { uid: "candidate-unverified" },
    });
    assert.equal(unverified.response.status, 403);
    assert.equal(applications.length, 0);
  });

  await t.test("creates the application for the authenticated verified candidate", async () => {
    const result = await send(`/api/jobs/${jobId}/apply`, {
      uid: "candidate-verified",
      method: "POST",
      body: { uid: "candidate-verified", email: "spoofed@example.test" },
    });

    assert.equal(result.response.status, 201);
    assert.equal(result.data.success, true);
    assert.equal(applications.length, 1);
    assert.equal(applications[0].firebaseUid, "candidate-verified");
    assert.equal(applications[0].email, "candidate@example.test");
  });
});
