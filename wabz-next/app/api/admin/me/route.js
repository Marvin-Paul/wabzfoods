import { NextResponse } from "next/server";
import { verifyIdToken } from "@/lib/firebaseAdmin";
import { createServiceClient } from "@/lib/supabaseServer";

/**
 * Same-origin admin session check. Verifies the Firebase ID token and returns
 * whether the caller is an admin in `profiles` (service-role lookup).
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
      console.error("Admin me token verify failed:", err?.code || msg || err);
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

    const email = decoded?.email?.trim().toLowerCase();
    if (!email) {
      return NextResponse.json({ error: "Your account has no email." }, { status: 403 });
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

    const { data, error } = await supabase
      .from("profiles")
      .select("is_admin")
      .ilike("email", email)
      .maybeSingle();
    if (error) {
      console.error("Admin me profile lookup failed:", error);
      return NextResponse.json(
        { error: "Couldn't verify admin access. Try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      email,
      isAdmin: data?.is_admin === true,
    });
  } catch (err) {
    console.error("Admin me request failed:", err);
    return NextResponse.json(
      { error: "Unauthorized or invalid request. Sign in again and retry." },
      { status: 401 }
    );
  }
}
