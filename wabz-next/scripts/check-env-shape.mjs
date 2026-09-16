/**
 * Prints only OK/FAIL booleans — never secret values.
 * Usage: node scripts/check-env-shape.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const envPath = path.join(root, ".env.local");
const env = fs.readFileSync(envPath, "utf8");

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
      /* keep raw */
    }
  }
  return v;
}

const url = get("NEXT_PUBLIC_SUPABASE_URL");
const anon = get("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const sr = get("SUPABASE_SERVICE_ROLE_KEY");
const fa = get("FIREBASE_SERVICE_ACCOUNT");
const boot = get("ADMIN_BOOTSTRAP_EMAILS");

console.log("supabase_url_ok", !!url && String(url).includes("apnxvhjlpahiepwntpmn"));
console.log("anon_present", !!anon && String(anon).length > 20);
console.log("service_role_present", !!sr && String(sr).length > 20);
console.log("bootstrap_present", !!boot);
console.log(
  "bootstrap_has_admin_email",
  String(boot || "")
    .toLowerCase()
    .includes("muwerezamarvin2023@gmail.com")
);

let faOk = false;
let faKeys = [];
let faPkOk = false;
let faPid = "";
let faEmailOk = false;
try {
  const j = typeof fa === "string" ? JSON.parse(fa) : fa;
  faOk = !!j && typeof j === "object";
  faKeys = Object.keys(j || {});
  faPid = j.project_id || "";
  faPkOk =
    typeof j.private_key === "string" &&
    j.private_key.includes("BEGIN PRIVATE KEY");
  faEmailOk =
    typeof j.client_email === "string" && j.client_email.includes("@");
} catch (e) {
  console.log("fa_parse_error_kind", e.name);
}
console.log("fa_parse_ok", faOk);
console.log(
  "fa_has_required_keys",
  ["type", "project_id", "private_key", "client_email"].every((k) =>
    faKeys.includes(k)
  )
);
console.log("fa_private_key_pem", faPkOk);
console.log("fa_project_id_set", !!faPid);
console.log("fa_client_email_set", faEmailOk);
console.log("fa_project_matches_client", faPid === "wabzfoods" || !faPid);
