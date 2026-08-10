import { NextResponse } from "next/server";
import admin from "firebase-admin";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://apnxvhjlpahiepwntpmn.supabase.co";

// Tables the admin panel may write to through this endpoint.
const ALLOWED_TABLES = new Set([
  "orders",
  "order_items",
  "food_items",
  "categories",
  "site_settings",
]);
const ALLOWED_ACTIONS = new Set(["insert", "update", "upsert", "delete"]);

// Lazily initialize Firebase Admin so the app works even before the service
// account is configured (writes just return an error until then).
function getFirebaseAdmin() {
  if (admin.apps.length) return admin;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not configured");
  const serviceAccount = JSON.parse(raw);
  return admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}

// Admin-only data writes for the admin panel. The caller's Firebase ID token is
// verified server-side, the caller must have the admin flag in `profiles`, and
// the write uses the Supabase service-role key (bypasses RLS). The anon browser
// key can never write to these tables.
export async function POST(request) {
  try {
    const { table, action, payload, match, upsert, idToken } = await request.json();

    if (!idToken) {
      return NextResponse.json({ error: "Missing token." }, { status: 400 });
    }
    if (!ALLOWED_TABLES.has(table) || !ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json({ error: "Unsupported operation." }, { status: 400 });
    }
    if ((action === "update" || action === "delete") && (!match || typeof match !== "object")) {
      return NextResponse.json({ error: "Missing match clause." }, { status: 400 });
    }
    if ((action === "insert" || action === "upsert") && !payload) {
      return NextResponse.json({ error: "Missing payload." }, { status: 400 });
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

    let result;
    switch (action) {
      case "insert":
        result = await supabase.from(table).insert(payload).select();
        break;
      case "upsert":
        result = await supabase
          .from(table)
          .upsert(payload, upsert || {})
          .select();
        break;
      case "update":
        result = await supabase.from(table).update(payload).match(match);
        break;
      case "delete":
        result = await supabase.from(table).delete().match(match);
        break;
    }
    if (result.error) {
      console.error(`Admin ${action} on ${table} failed:`, result.error);
      return NextResponse.json({ error: result.error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true, data: result.data });
  } catch (err) {
    console.error("Admin data request failed:", err);
    return NextResponse.json(
      { error: "Unauthorized or invalid request. Sign in again and retry." },
      { status: 401 }
    );
  }
}
