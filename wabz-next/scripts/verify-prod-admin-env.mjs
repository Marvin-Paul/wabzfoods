/** Run via: vercel env run -- node scripts/verify-prod-admin-env.mjs */
const email = "muwerezamarvin2023@gmail.com";
const boot = String(process.env.ADMIN_BOOTSTRAP_EMAILS || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

console.log("bootstrap_set", boot.length > 0);
console.log("bootstrap_count", boot.length);
console.log("bootstrap_has_target", boot.includes(email));

const faRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
let faOk = false;
let faErr = null;
let faPid = "";
try {
  let parsed = JSON.parse(faRaw || "");
  if (typeof parsed === "string") parsed = JSON.parse(parsed);
  const pk = String(parsed.private_key || "").replace(/\\n/g, "\n");
  faOk = pk.includes("BEGIN PRIVATE KEY") && !!parsed.client_email;
  faPid = parsed.project_id || "";
} catch (e) {
  faErr = e.name;
}
const expectedProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "wabzfoods-d178b";
console.log("fa_ok", faOk);
console.log("fa_err", faErr);
console.log("fa_project_set", !!faPid);
console.log("fa_project_id", faPid || "(empty)");
console.log("fa_project_ok", faPid === expectedProject);
console.log("expected_project", expectedProject);
console.log("public_project", process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "(unset)");
console.log("service_role_set", !!process.env.SUPABASE_SERVICE_ROLE_KEY);
console.log("supabase_url_set", !!process.env.NEXT_PUBLIC_SUPABASE_URL);
