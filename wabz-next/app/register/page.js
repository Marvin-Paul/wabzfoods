"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  completeGoogleRedirectSignIn,
  googleSignInErrorMessage,
  signInWithGoogle,
} from "@/lib/googleSignIn";
import { ensureAdminBootstrap } from "@/lib/ensureAdminBootstrap";
import { ensureProfile } from "@/lib/profile";
import { Button } from "@/components/ui/button";
import { UserPlus, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";

export default function Register() {
  const router = useRouter();
  const [error, setError] = useState("");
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
          if (!cancelled) router.replace("/");
          return;
        }
      } catch (err) {
        if (!cancelled) setError(googleSignInErrorMessage(err));
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleGoogle = async () => {
    setError("");
    setLoading(true);
    try {
      const { user, redirected } = await signInWithGoogle();
      if (redirected) return;
      await ensureProfile(user);
      await ensureAdminBootstrap(user);
      router.push("/");
    } catch (err) {
      setError(googleSignInErrorMessage(err));
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      icon={UserPlus}
      title="Create your account"
      subtitle="Sign up with your Google account"
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="text-primary font-medium hover:underline">
            Log in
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
        Your account is created automatically the first time you sign in with Google.
      </p>
    </AuthLayout>
  );
}
