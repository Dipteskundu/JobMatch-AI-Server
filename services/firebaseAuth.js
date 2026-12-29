const ALLOWED_PROVIDERS = new Set(["google.com", "github.com"]);

/** Validate a Firebase ID token using the owning project's Web API key. */
export async function verifyFirebaseIdToken(idToken, apiKey, fetchImpl = fetch) {
  const response = await fetchImpl(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
      signal: AbortSignal.timeout(8000),
    },
  );
  const body = await response.json().catch(() => null);
  const user = body?.users?.[0];
  return response.ok && user?.localId ? user : null;
}

/** Return only provider identities supported by the app. */
export function getFirebaseSocialIdentity(firebaseUser) {
  const identity = (firebaseUser?.providerUserInfo || []).find((entry) =>
    ALLOWED_PROVIDERS.has(entry.providerId),
  );
  if (!identity) return null;

  const email = String(firebaseUser.email || identity.email || "").trim().toLowerCase();
  if (!email) return null;

  return {
    identity,
    email,
    providerId: identity.providerId,
    providerUid: String(identity.rawId || identity.federatedId || ""),
    emailVerified: Boolean(firebaseUser.emailVerified),
  };
}

/** Return the Firebase email/password identity used by native sign-in. */
export function getFirebasePasswordIdentity(firebaseUser) {
  const identity = (firebaseUser?.providerUserInfo || []).find(
    (entry) => entry.providerId === "password",
  );
  const email = String(firebaseUser?.email || identity?.email || "")
    .trim()
    .toLowerCase();
  if (!identity || !email) return null;

  return {
    email,
    providerId: "password",
    emailVerified: Boolean(firebaseUser.emailVerified),
  };
}
