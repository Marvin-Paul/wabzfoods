/**
 * Smoke-test Supabase REST + schema bits. Never prints secrets.
 * Usage: node scripts/smoke-supabase.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const env = fs.readFileSync(path.join(root, ".env.local"), "utf8");

function get(key) {
  const m = env.match(new RegExp(`^${key}=(.*)$`, "m"));
  if (!m) return null;
  let v = m[1].trim();
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    try {
      v = JSON.parse(v);
    } catch {
      /* keep */
    }
  }
  return v;
}

const url = get("NEXT_PUBLIC_SUPABASE_URL");
const anon = get("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const sr = get("SUPABASE_SERVICE_ROLE_KEY");

async function probe(label, client, table, select = "*") {
  try {
    const { data, error, status } = await client
      .from(table)
      .select(select)
      .limit(1);
    if (error) {
      console.log(label, "FAIL", error.code || error.message);
      return false;
    }
    console.log(label, "OK", "rows", Array.isArray(data) ? data.length : 0, "http", status);
    return true;
  } catch (e) {
    console.log(label, "THROW", e.name, String(e.message).slice(0, 80));
    return false;
  }
}

const anonClient = createClient(url, anon, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const service = createClient(url, sr, {
  auth: { persistSession: false, autoRefreshToken: false },
});

console.log("=== anon REST ===");
await probe("food_items", anonClient, "food_items", "item_id,name");
await probe("categories", anonClient, "categories", "category_id,category_code");
await probe("site_settings", anonClient, "site_settings", "id,whatsapp,phone");
await probe("orders", anonClient, "orders", "order_id,status,status_updated_at");
await probe("promo_codes", anonClient, "promo_codes", "code,active");

console.log("=== service REST ===");
await probe("profiles_admin", service, "profiles", "email,is_admin");
await probe("orders_svc", service, "orders", "order_id,status,status_updated_at");

// Check admin profile
{
  const { data, error } = await service
    .from("profiles")
    .select("email,is_admin")
    .ilike("email", "muwerezamarvin2023@gmail.com")
    .maybeSingle();
  if (error) console.log("admin_profile FAIL", error.message);
  else
    console.log(
      "admin_profile",
      data ? { is_admin: data.is_admin, email_set: !!data.email } : "MISSING"
    );
}

// Check site_settings whatsapp
{
  const { data, error } = await service
    .from("site_settings")
    .select("id,whatsapp,phone")
    .eq("id", 1)
    .maybeSingle();
  if (error) console.log("settings FAIL", error.code || error.message);
  else
    console.log("settings", {
      has_whatsapp: data && "whatsapp" in data,
      whatsapp_ok: String(data?.whatsapp || "").includes("750260654"),
      phone_ok: String(data?.phone || "").includes("750260654"),
    });
}

// claim_promo_code RPC exists?
{
  const { error } = await service.rpc("claim_promo_code", { p_code: "__smoke_missing__" });
  if (!error) console.log("claim_promo_rpc OK (no-op on missing)");
  else if (/Could not find the function|PGRST202|42883/i.test(error.message || error.code || ""))
    console.log("claim_promo_rpc MISSING", error.code || error.message);
  else console.log("claim_promo_rpc callable", error.code || "ok-ish", String(error.message).slice(0, 60));
}

// status_updated_at column?
{
  const { data, error } = await service
    .from("orders")
    .select("order_id,status_updated_at")
    .limit(1);
  if (error && /status_updated_at|42703/i.test(error.message || ""))
    console.log("status_updated_at MISSING");
  else if (error) console.log("status_updated_at check FAIL", error.message);
  else console.log("status_updated_at OK");
}

// realtime publication — can't query via REST easily; note for user
console.log("realtime_publication CHECK_VIA_SQL (see 20260328_apply_live.sql §5)");
