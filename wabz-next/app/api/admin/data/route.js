import { NextResponse } from "next/server";
import { verifyIdToken } from "@/lib/firebaseAdmin";
import { createServiceClient } from "@/lib/supabaseServer";

// Tables the admin panel may write to through this endpoint.
const ALLOWED_TABLES = new Set([
  "orders",
  "order_items",
  "food_items",
  "categories",
  "site_settings",
  "promo_codes",
  "feedback",
]);
const READ_ONLY_TABLES = new Set(["profiles"]);
const ALLOWED_ACTIONS = new Set(["insert", "update", "upsert", "delete", "select"]);

async function requireAdmin(idToken) {
  if (!idToken) {
    return { error: NextResponse.json({ error: "Missing token." }, { status: 400 }) };
  }

  let decoded;
  try {
    decoded = await verifyIdToken(idToken);
  } catch (err) {
    const msg = String(err?.message || "");
    console.error("Admin token verify failed:", err?.code || msg || err);
    if (/FIREBASE_SERVICE_ACCOUNT|not valid JSON|not configured|private_key/i.test(msg)) {
      return {
        error: NextResponse.json(
          { error: "Server auth is misconfigured. Check FIREBASE_SERVICE_ACCOUNT." },
          { status: 500 }
        ),
      };
    }
    return {
      error: NextResponse.json(
        { error: "Unauthorized or invalid request. Sign in again and retry." },
        { status: 401 }
      ),
    };
  }

  const callerEmail = decoded?.email?.trim().toLowerCase();
  if (!callerEmail) {
    return {
      error: NextResponse.json({ error: "Your account has no email." }, { status: 403 }),
    };
  }

  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return {
      error: NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is not configured." },
        { status: 500 }
      ),
    };
  }

  const { data: caller, error: profileError } = await supabase
    .from("profiles")
    .select("is_admin")
    .ilike("email", callerEmail)
    .maybeSingle();
  if (profileError) {
    console.error("Admin profile lookup failed:", profileError);
    return {
      error: NextResponse.json(
        { error: "Couldn't verify admin access. Try again." },
        { status: 500 }
      ),
    };
  }
  if (!caller?.is_admin) {
    return {
      error: NextResponse.json({ error: "You don't have admin access." }, { status: 403 }),
    };
  }

  return { supabase, callerEmail };
}

// Admin-only data access for the admin panel. The caller's Firebase ID token is
// verified server-side, the caller must have the admin flag in `profiles`, and
// the query uses the Supabase service-role key (bypasses RLS). Prefer this over
// browser→Supabase direct calls when those fail (CORS/network null status).
export async function POST(request) {
  try {
    const body = await request.json();
    const { table, action, payload, match, upsert, idToken, select, order, limit } = body;

    if (
      (!ALLOWED_TABLES.has(table) && !READ_ONLY_TABLES.has(table)) ||
      !ALLOWED_ACTIONS.has(action)
    ) {
      return NextResponse.json({ error: "Unsupported operation." }, { status: 400 });
    }
    if (READ_ONLY_TABLES.has(table) && action !== "select") {
      return NextResponse.json({ error: "Unsupported operation." }, { status: 400 });
    }
    if ((action === "update" || action === "delete") && (!match || typeof match !== "object")) {
      return NextResponse.json({ error: "Missing match clause." }, { status: 400 });
    }
    if ((action === "insert" || action === "upsert") && !payload) {
      return NextResponse.json({ error: "Missing payload." }, { status: 400 });
    }

    const auth = await requireAdmin(idToken);
    if (auth.error) return auth.error;
    const { supabase } = auth;

    let result;
    switch (action) {
      case "select": {
        let q = supabase.from(table).select(select || "*");
        if (match && typeof match === "object") {
          q = q.match(match);
        }
        if (order?.column) {
          q = q.order(order.column, {
            ascending: order.ascending !== false,
          });
        }
        if (typeof limit === "number" && limit > 0) {
          q = q.limit(Math.min(limit, 500));
        }
        result = await q;
        break;
      }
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
        // `.select()` so callers can verify rows were actually matched/updated
        // (a silent 0-row update previously looked successful to the admin UI).
        result = await supabase.from(table).update(payload).match(match).select();
        break;
      case "delete":
        result = await supabase.from(table).delete().match(match).select();
        break;
    }
    if (result.error) {
      console.error(`Admin ${action} on ${table} failed:`, result.error);
      return NextResponse.json({ error: result.error.message }, { status: 400 });
    }
    if (
      (action === "update" || action === "delete") &&
      Array.isArray(result.data) &&
      result.data.length === 0
    ) {
      return NextResponse.json(
        { error: "No matching rows updated. Refresh and try again." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, data: result.data });
  } catch (err) {
    console.error("Admin data request failed:", err);
    const msg = String(err?.message || "");
    if (msg.includes("FIREBASE_SERVICE_ACCOUNT") || msg.includes("SUPABASE_SERVICE_ROLE")) {
      return NextResponse.json({ error: msg }, { status: 500 });
    }
    return NextResponse.json(
      { error: "Unauthorized or invalid request. Sign in again and retry." },
      { status: 401 }
    );
  }
}
