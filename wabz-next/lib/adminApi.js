import { auth } from "@/lib/firebaseClient";

// Write to a table through the secure admin endpoint. The server verifies the
// caller's Firebase ID token and admin role before touching the database.
export async function adminWrite(table, action, payload, match, options) {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) {
    throw new Error("You need to sign in again.");
  }
  const res = await fetch("/api/admin/data", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      table,
      action,
      payload: payload ?? null,
      match: match ?? null,
      ...(options || {}),
      idToken,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error || "Request failed. Please try again.");
  }
  return body;
}
