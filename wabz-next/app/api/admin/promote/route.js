import { NextResponse } from "next/server";
import { verifyIdToken } from "@/lib/firebaseAdmin";
import { isBootstrapEmail } from "@/lib/adminBootstrap";
import { createServiceClient } from "@/lib/supabaseServer";

// Promote a user to admin. An existing admin may promote others; an allowlisted
// bootstrap email may self-promote. The caller's Firebase ID token is verified
// server-side, and the write uses the Supabase service-role key (bypasses RLS).
export async function POST(request) {
  try {
    const { email, idToken } = await request.json();
    if (!email || !idToken) {
      return NextResponse.json({ error: "Missing email or token." }, { status: 400 });
    }

    let decoded;
    try {
      decoded = await verifyIdToken(idToken);
    } catch (err) {
      const msg = String(err?.message || "");
      console.error("Promote token verify failed:", err?.code || msg || err);
      if (/FIREBASE_SERVICE_ACCOUNT|not valid JSON|not configured|private_key/i.test(msg)) {
        return NextResponse.json(
          { error: "Server auth is misconfigured. Check FIREBASE_SERVICE_ACCOUNT." },
          { status: 500 }
        );
      }
      return NextResponse.json(
        { error: "Unauthorized or invalid request. Sign in again and retry." },
        { status: 401 }
      );
    }
    const callerEmail = decoded?.email?.trim().toLowerCase();
    if (!callerEmail) {
      return NextResponse.json({ error: "Your account has no email." }, { status: 403 });
    }

    const targetEmail = String(email).trim().toLowerCase();
    if (!targetEmail) {
      return NextResponse.json({ error: "Missing email or token." }, { status: 400 });
    }

    let supabase;
    try {
      supabase = createServiceClient();
    } catch {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
        { status: 500 }
      );
    }

    // Existing admins can promote anyone; bootstrap allowlist may only self-promote.
    const { data: caller } = await supabase
      .from("profiles")
      .select("is_admin")
      .ilike("email", callerEmail)
      .maybeSingle();
    const bootstrapSelf =
      isBootstrapEmail(callerEmail) && targetEmail === callerEmail;
    if (!caller?.is_admin && !bootstrapSelf) {
      return NextResponse.json({ error: "You don't have admin access." }, { status: 403 });
    }

    const { data: updated, error } = await supabase
      .from("profiles")
      .update({ is_admin: true, email: targetEmail })
      .ilike("email", targetEmail)
      .select("email");
    if (error) {
      console.error("Promote error:", error);
      return NextResponse.json(
        { error: "Couldn't update that account. Make sure they've signed in at least once." },
        { status: 500 }
      );
    }
    if (!updated?.length) {
      return NextResponse.json(
        {
          error:
            "No account found for that email. Ask them to sign in with Google once, then try again.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Promote request failed:", err);
    return NextResponse.json(
      { error: "Unauthorized or invalid request. Sign in again and retry." },
      { status: 401 }
    );
  }
}
