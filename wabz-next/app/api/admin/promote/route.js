import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://apnxvhjlpahiepwntpmn.supabase.co";

// Lazily initialize Firebase Admin so the app works even before the service
// account is configured (promotion just returns an error until then).
function getFirebaseAdmin() {
  if (admin.apps.length) return admin;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not configured");
  const serviceAccount = JSON.parse(raw);
  return admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

// Promote a user to admin. Only an existing admin may promote others — the
// caller's Firebase ID token is verified server-side, and the write uses the
// Supabase service-role key (which bypasses RLS) so the anon client can never
// grant itself admin.
export async function POST(request) {
  try {
    const { email, idToken } = await request.json();
    if (!email || !idToken) {
      return NextResponse.json({ error: "Missing email or token." }, { status: 400 });
    }

    const firebase = getFirebaseAdmin();
    const decoded = await firebase.auth().verifyIdToken(idToken);
    const callerEmail = decoded?.email;
    if (!callerEmail) {
      return NextResponse.json({ error: "Your account has no email." }, { status: 403 });
    }

    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!serviceKey) {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
        { status: 500 }
      );
    }
    const supabase = createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false } });

    // The caller must already be an admin.
    const { data: caller } = await supabase
      .from("profiles")
      .select("is_admin")
      .eq("email", callerEmail)
      .maybeSingle();
    if (!caller?.is_admin) {
      return NextResponse.json({ error: "You don't have admin access." }, { status: 403 });
    }

    const { error } = await supabase
      .from("profiles")
      .update({ is_admin: true })
      .eq("email", email.trim().toLowerCase());
    if (error) {
      console.error("Promote error:", error);
      return NextResponse.json(
        { error: "Couldn't update that account. Make sure they've signed in at least once." },
        { status: 500 }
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
