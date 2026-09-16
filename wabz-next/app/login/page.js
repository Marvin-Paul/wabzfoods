"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  completeGoogleRedirectSignIn,
  googleSignInErrorMessage,
  signInWithGoogle,
} from "@/lib/googleSignIn";
import { ensureAdminBootstrap } from "@/lib/ensureAdminBootstrap";
import { ensureProfile } from "@/lib/profile";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebaseClient";
import { Button } from "@/components/ui/button";
import { LogIn, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";

function safeNextPath(next) {
  if (typeof next !== "string") return "/";
  if (!next.startsWith("/") || next.startsWith("//")) return "/";
  return next;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const needsSignIn = searchParams.get("msg") === "signin";
  const [error, setError] = useState(
    needsSignIn ? "Your admin session expired. Sign in with Google to continue." : ""
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await completeGoogleRedirectSignIn();
        if (cancelled) return;
        if (result?.user) {
          await ensureProfile(result.user);
          await ensureAdminBootstrap(result.user);
          if (!cancelled) router.replace(nextPath);
          return;
        }
      } catch (err) {
        if (!cancelled) setError(googleSignInErrorMessage(err));
      }

      // Already signed in (e.g. /login?next=/admin after visiting admin while
      // logged in) — honor next without forcing another Google click.
      const existing = auth.currentUser;
      if (existing) {
        await ensureProfile(existing);
        await ensureAdminBootstrap(existing);
        if (!cancelled) router.replace(nextPath);
        return;
      }

      if (!cancelled) setLoading(false);
    })();

    // Cover the brief window where Firebase restores the session after mount.
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (cancelled || !fbUser) return;
      await ensureProfile(fbUser);
      await ensureAdminBootstrap(fbUser);
      if (!cancelled) router.replace(nextPath);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [router, nextPath]);

  const handleGoogle = async () => {
    setError("");
    setLoading(true);
    try {
      const { user, redirected } = await signInWithGoogle();
      if (redirected) return;
      await ensureProfile(user);
      await ensureAdminBootstrap(user);
      router.push(nextPath);
    } catch (err) {
      setError(googleSignInErrorMessage(err));
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      icon={LogIn}
      title="Welcome back"
      subtitle="Log in with your Google account"
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link href="/register" className="text-primary font-medium hover:underline">
            Sign up with Google
          </Link>
        </>
      }
    >
      {error && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}
      <Button
        variant="outline"
        className="w-full h-12 text-sm font-medium"
        onClick={handleGoogle}
        disabled={loading}
      >
        {loading ? (
          <>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Connecting to Google...
          </>
        ) : (
          <>
            <GoogleIcon className="w-5 h-5 mr-2" />
            Continue with Google
          </>
        )}
      </Button>
      <p className="text-center text-xs text-muted-foreground mt-4">
        By continuing you agree to sign in to Wabz Foods using your Google account.
      </p>
    </AuthLayout>
  );
}

export default function Login() {
  return (
    <Suspense
      fallback={
        <AuthLayout icon={LogIn} title="Welcome back" subtitle="Log in with your Google account">
          <Button variant="outline" className="w-full h-12 text-sm font-medium" disabled>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            Connecting to Google...
          </Button>
        </AuthLayout>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
