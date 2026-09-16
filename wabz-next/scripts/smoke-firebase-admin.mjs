/**
 * Verify Firebase Admin can init + load cert. Never prints secrets.
 * Usage: node scripts/smoke-firebase-admin.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { cert, getApps, initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const env = fs.readFileSync(path.join(root, ".env.local"), "utf8");

function get(key) {
  const m = env.match(new RegExp(`^${key}=(.*)$`, "m"));
  if (!m) return null;
  let v = m[1].trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    try {
      v = JSON.parse(v);
    } catch {
      /* keep */
    }
  }
  return v;
}

const raw = get("FIREBASE_SERVICE_ACCOUNT");
let sa;
try {
  sa = typeof raw === "string" ? JSON.parse(raw) : raw;
  console.log("parse_ok", true);
} catch (e) {
  console.log("parse_ok", false, e.name);
  process.exit(1);
}

// Normalize literal \n in private_key (common .env paste issue)
if (typeof sa.private_key === "string" && sa.private_key.includes("\\n")) {
  sa = { ...sa, private_key: sa.private_key.replace(/\\n/g, "\n") };
  console.log("normalized_escaped_newlines", true);
} else {
  console.log("normalized_escaped_newlines", false);
}

const expectedProject = get("NEXT_PUBLIC_FIREBASE_PROJECT_ID") || "wabzfoods-d178b";
console.log("expected_project", expectedProject);
console.log("project_id_ok", sa.project_id === expectedProject);
console.log("pem_ok", String(sa.private_key || "").includes("BEGIN PRIVATE KEY"));

let app;
try {
  app = initializeApp({ credential: cert(sa) }, "smoke-check");
  const auth = getAuth(app);
  // listUsers(1) proves the credential works against Google APIs
  const result = await auth.listUsers(1);
  console.log("credential_works", true);
  console.log("listUsers_ok", Array.isArray(result.users));
} catch (e) {
  console.log("credential_works", false);
  console.log("error_code", e.code || e.errorInfo?.code || e.name);
  console.log(
    "error_kind",
    String(e.message || "")
      .split("\n")[0]
      .slice(0, 120)
  );
} finally {
  if (app) {
    try {
      await deleteApp(app);
    } catch {
      /* ignore */
    }
  }
}
