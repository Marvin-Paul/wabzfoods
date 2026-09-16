import { NextResponse } from "next/server";
import { verifyIdToken } from "@/lib/firebaseAdmin";
import { createClient } from "@supabase/supabase-js";
import { isBootstrapEmail } from "@/lib/adminBootstrap";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://apnxvhjlpahiepwntpmn.supabase.co";

/**
 * One-time / allowlist admin elevation.
 * Caller must present a valid Firebase ID token whose email is listed in
 * ADMIN_BOOTSTRAP_EMAILS. Uses the Supabase service role so RLS / the
 * profiles_lock_is_admin trigger cannot block the write.
 */
export async function POST(request) {
  try {
    const { idToken } = await request.json();
    if (!idToken) {
      return NextResponse.json({ error: "Missing token." }, { status: 400 });
    }

    let decoded;
    try {
      decoded = await verifyIdToken(idToken);
    } catch (err) {
      const msg = String(err?.message || "");
      console.error("Bootstrap token verify failed:", err?.code || msg || err);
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

    if (!isBootstrapEmail(callerEmail)) {
      return NextResponse.json(
        { error: "This account is not on the admin bootstrap allowlist." },
        { status: 403 }
      );
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
        { status: 500 }
      );
    }
    const supabase = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false } });

    const { data: existing } = await supabase
      .from("profiles")
      .select("email, is_admin")
      .ilike("email", callerEmail)
      .maybeSingle();

    if (existing?.is_admin) {
      return NextResponse.json({ ok: true, alreadyAdmin: true });
    }

    let updated;
    let error;
    if (existing) {
      ({ data: updated, error } = await supabase
        .from("profiles")
        .update({ is_admin: true, email: callerEmail })
        .ilike("email", callerEmail)
        .select("email"));
    } else {
      const fullName = decoded.name || callerEmail.split("@")[0];
      ({ data: updated, error } = await supabase
        .from("profiles")
        .insert({ email: callerEmail, full_name: fullName, is_admin: true })
        .select("email"));
    }

    if (error) {
      console.error("Bootstrap promote error:", error);
      return NextResponse.json(
        { error: "Couldn't elevate this account. Try signing in again." },
        { status: 500 }
      );
    }
    if (!updated?.length) {
      return NextResponse.json(
        { error: "Couldn't elevate this account. Try signing in again." },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true, alreadyAdmin: false });
  } catch (err) {
    console.error("Bootstrap request failed:", err);
    return NextResponse.json(
      { error: "Unauthorized or invalid request. Sign in again and retry." },
      { status: 401 }
    );
  }
}
