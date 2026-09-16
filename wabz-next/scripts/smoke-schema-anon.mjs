/**
 * Anon-only schema probes — no service role. Never prints secrets.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createClient } from "@supabase/supabase-js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const env = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const get = (k) => {
  const m = env.match(new RegExp(`^${k}=(.*)$`, "m"));
  return m ? m[1].trim() : null;
};

const sb = createClient(get("NEXT_PUBLIC_SUPABASE_URL"), get("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function hasCol(table, col) {
  const { error } = await sb.from(table).select(col).limit(1);
  if (!error) return true;
  if (/42703|does not exist|PGRST204/i.test(error.message || error.code || "")) return false;
  console.log("col_check_err", table, col, error.code || error.message);
  return null;
}

async function hasTable(table) {
  const { error } = await sb.from(table).select("*").limit(1);
  if (!error) return true;
  if (/PGRST205|does not exist/i.test(error.message || error.code || "")) return false;
  console.log("table_check_err", table, error.code || error.message);
  return null;
}

console.log("food_items", await hasTable("food_items"));
console.log("categories", await hasTable("categories"));
console.log("orders", await hasTable("orders"));
console.log("site_settings", await hasTable("site_settings"));
console.log("promo_codes_table", await hasTable("promo_codes"));
console.log("col_whatsapp", await hasCol("site_settings", "whatsapp"));
console.log("col_phone", await hasCol("site_settings", "phone"));
console.log("col_status_updated_at", await hasCol("orders", "status_updated_at"));

const settings = await sb.from("site_settings").select("*").eq("id", 1).maybeSingle();
if (settings.error) console.log("settings_star_err", settings.error.code);
else
  console.log(
    "settings_cols",
    Object.keys(settings.data || {})
      .sort()
      .join(",")
  );

const food = await sb
  .from("food_items")
  .select("item_id,name,is_available")
  .eq("is_available", true)
  .limit(3);
console.log("menu_sample_count", food.data?.length ?? 0, food.error?.message || "ok");
