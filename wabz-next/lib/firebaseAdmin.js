import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

/**
 * Firebase Admin (modular API — firebase-admin v12+).
 * Do not use `import admin from "firebase-admin"` + `admin.apps` /
 * `admin.credential` — those are undefined in current packages and cause
 * every /api/admin/* call to fall into the catch-all 401.
 */

function loadServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw || !String(raw).trim()) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT is not configured");
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Next/dotenv sometimes leaves surrounding quotes; try once more.
    const trimmed = String(raw)
      .trim()
      .replace(/^['"]|['"]$/g, "");
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error("FIREBASE_SERVICE_ACCOUNT is not valid JSON");
    }
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("FIREBASE_SERVICE_ACCOUNT is not valid JSON");
  }

  // .env pastes often store PEM newlines as literal \n sequences.
  if (typeof parsed.private_key === "string" && parsed.private_key.includes("\\n")) {
    parsed = {
      ...parsed,
      private_key: parsed.private_key.replace(/\\n/g, "\n"),
    };
  }

  if (!parsed.private_key || !parsed.client_email) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT is missing private_key or client_email");
  }

  // Client + server must use the same Firebase project (wabzfoods-d178b).
  const expected = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "wabzfoods-d178b";
  if (parsed.project_id && parsed.project_id !== expected) {
    throw new Error(
      `FIREBASE_SERVICE_ACCOUNT project_id is "${parsed.project_id}" but app expects "${expected}". Download a new service account JSON from Firebase Console for ${expected}.`
    );
  }

  return parsed;
}

export function getFirebaseAuth() {
  if (!getApps().length) {
    initializeApp({ credential: cert(loadServiceAccount()) });
  }
  return getAuth();
}

export async function verifyIdToken(idToken) {
  if (!idToken || typeof idToken !== "string") {
    const err = new Error("Missing ID token");
    err.code = "auth/argument-error";
    throw err;
  }
  return getFirebaseAuth().verifyIdToken(idToken);
}
