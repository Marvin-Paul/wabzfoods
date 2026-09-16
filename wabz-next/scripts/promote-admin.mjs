/**
 * Promote a Google-signed-in profile to admin using the service role key.
 *
 * Usage (from wabz-next):
 *   node scripts/promote-admin.mjs you@gmail.com
 *
 * Requires .env.local with NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
 * The profile row must already exist (user signed in with Google at least once).
 */
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envPath = path.join(root, ".env.local");

function loadEnv(file) {
  if (!fs.existsSync(file)) return {};
  return Object.fromEntries(
    fs
      .readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith("#") && l.includes("="))
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
      })
  );
}

const env = loadEnv(envPath);
const email = String(process.argv[2] || "")
  .trim()
  .toLowerCase();

if (!email || !email.includes("@")) {
  console.error("Usage: node scripts/promote-admin.mjs you@gmail.com");
  process.exit(1);
}

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });

const { data: existing, error: findErr } = await supabase
  .from("profiles")
  .select("email, is_admin")
  .ilike("email", email)
  .maybeSingle();

if (findErr) {
  console.error("Lookup failed:", findErr.message);
  process.exit(1);
}

if (!existing) {
  console.error(
    "No profile found for that email. Sign in with Google once in the app, then re-run this script."
  );
  process.exit(1);
}

if (existing.is_admin) {
  console.log("Already admin.");
  process.exit(0);
}

const { data, error } = await supabase
  .from("profiles")
  .update({ is_admin: true, email })
  .ilike("email", email)
  .select("email");

if (error || !data?.length) {
  console.error("Promote failed:", error?.message || "no rows updated");
  process.exit(1);
}

console.log("Promoted to admin.");
