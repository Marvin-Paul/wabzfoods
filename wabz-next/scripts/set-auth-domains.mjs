/**
 * Add authorized domains on Firebase project using service account.
 * Usage:
 *   node scripts/set-auth-domains.mjs
 *   node scripts/set-auth-domains.mjs [path-to-sa.json]
 * Prefers argv path; else FIREBASE_SERVICE_ACCOUNT from .env.local; else downloads JSON.
 * Never prints private_key. Requires Auth already initialized (Console Get started).
 */
import fs from "fs";
import path from "path";
import { createSign } from "crypto";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadSa() {
  const argPath = process.argv[2];
  if (argPath && fs.existsSync(argPath)) {
    let raw = fs.readFileSync(argPath, "utf8").trim();
    if (!raw.startsWith("{")) raw = "{" + raw;
    return JSON.parse(raw);
  }
  const envPath = path.join(root, ".env.local");
  if (fs.existsSync(envPath)) {
    const text = fs.readFileSync(envPath, "utf8");
    const line = text.split(/\r?\n/).find((l) => l.startsWith("FIREBASE_SERVICE_ACCOUNT="));
    if (line) {
      let raw = line.slice("FIREBASE_SERVICE_ACCOUNT=".length).trim();
      if (
        (raw.startsWith('"') && raw.endsWith('"')) ||
        (raw.startsWith("'") && raw.endsWith("'"))
      ) {
        raw = raw.slice(1, -1);
      }
      const sa = JSON.parse(raw);
      sa.private_key = String(sa.private_key).replace(/\\n/g, "\n");
      return sa;
    }
  }
  const fallback = "d:\\downloads\\wabzfoods-d178b-firebase-adminsdk-fbsvc-b0b0c621ba.json";
  let raw = fs.readFileSync(fallback, "utf8").trim();
  if (!raw.startsWith("{")) raw = "{" + raw;
  return JSON.parse(raw);
}

const sa = loadSa();
if (sa.project_id !== "wabzfoods-d178b") {
  console.error("WRONG_PROJECT", sa.project_id);
  process.exit(1);
}
console.log("sa_project", sa.project_id);
console.log("sa_email", sa.client_email);

const domainsWanted = [
  "localhost",
  "wabzfoods.vercel.app",
  "wabzfoods-marvin-pauls-projects.vercel.app",
];

function b64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope:
        "https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/firebase https://www.googleapis.com/auth/cloud-platform",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  const sig = signer
    .sign(sa.private_key)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  const jwt = `${unsigned}.${sig}`;

  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: jwt,
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = await res.json();
  if (!json.access_token) {
    console.error("token_fail", json.error || res.status);
    process.exit(1);
  }
  return json.access_token;
}

const token = await getAccessToken();
const project = sa.project_id;
const getUrl = `https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config`;
const getRes = await fetch(getUrl, {
  headers: { Authorization: `Bearer ${token}` },
});
const cfg = await getRes.json();
if (!getRes.ok) {
  console.error("get_config_fail", getRes.status, cfg.error?.message || cfg);
  process.exit(1);
}

const existing = Array.isArray(cfg.authorizedDomains) ? cfg.authorizedDomains : [];
const merged = Array.from(new Set([...existing, ...domainsWanted]));
console.log("domains_before", existing.join(","));
console.log("domains_after", merged.join(","));

const patchRes = await fetch(`${getUrl}?updateMask=authorizedDomains`, {
  method: "PATCH",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ authorizedDomains: merged }),
});
const patched = await patchRes.json();
if (!patchRes.ok) {
  console.error("patch_fail", patchRes.status, patched.error?.message || patched);
  process.exit(1);
}
console.log("domains_ok", true);
console.log("domains_final", (patched.authorizedDomains || []).join(","));
