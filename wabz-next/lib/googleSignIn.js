"use client";

import {
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
} from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebaseClient";

const REDIRECT_FALLBACK_CODES = new Set([
  "auth/popup-blocked",
  "auth/cancelled-popup-request",
]);

/**
 * Prefer popup sign-in; if the browser blocks it, fall back to full-page redirect.
 * When redirect starts, this resolves with `{ redirected: true }` (no user yet).
 */
export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return { user: result.user, redirected: false };
  } catch (err) {
    if (!REDIRECT_FALLBACK_CODES.has(err?.code)) {
      throw err;
    }
    try {
      await signInWithRedirect(auth, googleProvider);
      return { user: null, redirected: true };
    } catch (redirectErr) {
      const message =
        "Google sign-in could not open (popup blocked and redirect failed). Allow popups for this site, or open the app in a normal browser tab and try again.";
      const wrapped = new Error(message);
      wrapped.code = redirectErr?.code || err?.code;
      wrapped.cause = redirectErr;
      throw wrapped;
    }
  }
}

// Cache once — React Strict Mode remounts would otherwise call getRedirectResult
// twice and the second call returns null after the result was consumed.
let redirectResultPromise = null;

/** Complete a pending Google redirect sign-in after returning to the app. */
export function completeGoogleRedirectSignIn() {
  if (!redirectResultPromise) {
    redirectResultPromise = getRedirectResult(auth);
  }
  return redirectResultPromise;
}

export function googleSignInErrorMessage(err) {
  if (!err) return "Could not sign in with Google. Please try again.";
  if (err.code === "auth/popup-closed-by-user") {
    return "Sign-in window was closed. Try again.";
  }
  if (err.code === "auth/popup-blocked") {
    return "Sign-in popup was blocked. Allow popups for this site, or try again.";
  }
  return err.message || "Could not sign in with Google. Please try again.";
}
