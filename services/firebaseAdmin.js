import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

let adminAuth = null;

/** Admin Auth is loaded only by the one-time migration tool. */
export function getFirebaseAdminAuth() {
  if (adminAuth) return adminAuth;

  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!rawServiceAccount) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is required for the Firebase Auth migration.");
  }

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(rawServiceAccount);
  } catch {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON must contain valid service account JSON.");
  }

  const expectedProjectId =
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID;
  if (expectedProjectId && serviceAccount.project_id !== expectedProjectId) {
    throw new Error("Firebase service account project does not match the configured Firebase project.");
  }

  const appName = `jobmatch-auth-migration-${serviceAccount.project_id}`;
  const app = getApps().find((candidate) => candidate.name === appName) ||
    initializeApp({ credential: cert(serviceAccount) }, appName);
  adminAuth = getAuth(app);
  return adminAuth;
}
