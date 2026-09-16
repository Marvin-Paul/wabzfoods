/**
 * Load .env.local the way Next does, then init Firebase Admin + service client.
 * Never prints secrets.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { createClient } from "@supabase/supabase-js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Mimic Next/dotenv: first wins, no overwrite
function loadEnvLocal() {
  const text = fs.readFileSync(path.join(root, ".env.local"), "utf8");
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1);
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadEnvLocal();

const { getFirebaseAuth } = await import(
  pathToFileURL(path.join(root, "lib", "firebaseAdmin.js")).href
);

try {
  const auth = getFirebaseAuth();
  const listed = await auth.listUsers(1);
  console.log("next_env_firebase_admin", "OK", "users_page", Array.isArray(listed.users));
} catch (e) {
  console.log("next_env_firebase_admin", "FAIL", e.code || e.name, String(e.message).slice(0, 100));
}

try {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const sb = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await sb
    .from("profiles")
    .select("is_admin")
    .ilike("email", "muwerezamarvin2023@gmail.com")
    .maybeSingle();
  if (error) console.log("next_env_service_profile", "FAIL", error.code);
  else console.log("next_env_service_profile", "OK", "is_admin", data?.is_admin === true);
} catch (e) {
  console.log("next_env_service_profile", "FAIL", e.name);
}
