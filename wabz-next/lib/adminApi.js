import { auth } from "@/lib/firebaseClient";
import { onAuthStateChanged } from "firebase/auth";

/** Wait until Firebase finishes restoring the persisted session (or none). */
let authReadyPromise;
export function whenAuthReady() {
  if (typeof window === "undefined") {
    return Promise.resolve(auth.currentUser);
  }
  if (typeof auth.authStateReady === "function") {
    return auth.authStateReady().then(() => auth.currentUser);
  }
  if (!authReadyPromise) {
    authReadyPromise = new Promise((resolve) => {
      const unsub = onAuthStateChanged(auth, (user) => {
        unsub();
        resolve(user);
      });
    });
  }
  return authReadyPromise;
}

async function getIdTokenOrThrow() {
  let user = auth.currentUser;
  if (!user) {
    user = await whenAuthReady();
  }
  // One short retry — IndexedDB restore can lag a tick past authStateReady.
  if (!user) {
    await new Promise((r) => setTimeout(r, 50));
    user = auth.currentUser;
  }
  if (!user) {
    throw new Error("You need to sign in again.");
  }
  try {
    return await user.getIdToken();
  } catch {
    // Force refresh once if the cached token is stale.
    return await user.getIdToken(true);
  }
}

async function adminRequest(body) {
  const idToken = await getIdTokenOrThrow();
  const res = await fetch("/api/admin/data", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, idToken }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.error || "Request failed. Please try again.");
  }
  return payload;
}

// Write to a table through the secure admin endpoint. The server verifies the
// caller's Firebase ID token and admin role before touching the database.
export async function adminWrite(table, action, payload, match, options) {
  return adminRequest({
    table,
    action,
    payload: payload ?? null,
    match: match ?? null,
    ...(options || {}),
  });
}

// Same-origin admin read (avoids flaky browser→Supabase REST / CORS-null).
export async function adminRead(table, { select, match, order, limit } = {}) {
  const body = await adminRequest({
    table,
    action: "select",
    select: select || "*",
    match: match ?? null,
    order: order ?? null,
    limit: limit ?? null,
  });
  return body.data || [];
}

/** Server-side admin check (same-origin; does not depend on browser→Supabase). */
export async function adminSession() {
  const idToken = await getIdTokenOrThrow();
  const res = await fetch("/api/admin/me", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.error || "Couldn't verify admin session.");
  }
  return payload;
}

/** List profiles (Firebase users mirrored in `profiles`) via service-role admin API. */
export async function adminListUsers() {
  const idToken = await getIdTokenOrThrow();
  const res = await fetch("/api/admin/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.error || "Couldn't load users.");
  }
  return payload.users || [];
}

/** Promote an existing profile to admin (service-role; never from the client). */
export async function adminPromoteUser(email) {
  const idToken = await getIdTokenOrThrow();
  const res = await fetch("/api/admin/promote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: String(email || "").trim(), idToken }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.error || "Couldn't promote that account.");
  }
  return payload;
}
