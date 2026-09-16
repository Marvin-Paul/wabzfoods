"use client";

import { auth } from "@/lib/firebaseClient";

/**
 * After Google sign-in, ask the server to elevate this account if its email is
 * listed in ADMIN_BOOTSTRAP_EMAILS. Safe to call for every user — non-allowlisted
 * accounts get 403 and are ignored.
 */
export async function ensureAdminBootstrap(user = auth.currentUser) {
  if (!user) return false;
  try {
    const idToken = await user.getIdToken();
    const res = await fetch("/api/admin/bootstrap", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) return false;
    const body = await res.json().catch(() => ({}));
    return body?.ok === true;
  } catch {
    return false;
  }
}
