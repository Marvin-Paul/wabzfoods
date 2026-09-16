/**
 * Urgent: try enable Auth + domains for wabzfoods-d178b.
 * Tries project ID and numeric project number. No secrets printed.
 */
import fs from "fs";
import path from "path";
import { createSign } from "crypto";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROJECT_ID = "wabzfoods-d178b";
const PROJECT_NUMBER = "270272164846";
const PROJECT_REFS = [
  PROJECT_ID,
  PROJECT_NUMBER,
  `projects/${PROJECT_ID}`,
  `projects/${PROJECT_NUMBER}`,
];
const domainsWanted = [
  "localhost",
  "wabzfoods.vercel.app",
  "wabzfoods-marvin-pauls-projects.vercel.app",
];

const text = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const line = text.split(/\r?\n/).find((l) => l.startsWith("FIREBASE_SERVICE_ACCOUNT="));
if (!line) throw new Error("no FIREBASE_SERVICE_ACCOUNT");
let raw = line.slice("FIREBASE_SERVICE_ACCOUNT=".length).trim();
if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")))
  raw = raw.slice(1, -1);
const sa = JSON.parse(raw);
sa.private_key = String(sa.private_key).replace(/\\n/g, "\n");
if (sa.project_id !== PROJECT_ID) throw new Error("WRONG_PROJECT " + sa.project_id);
console.log("sa_ok", sa.client_email);
console.log("project_id", PROJECT_ID);
console.log("project_number", PROJECT_NUMBER);

function b64url(i) {
  return Buffer.from(i)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function token() {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/cloud-platform",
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
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: `${unsigned}.${sig}`,
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const json = await res.json();
  if (!json.access_token) throw new Error("token_fail " + (json.error || res.status));
  return json.access_token;
}

async function call(t, method, url, body, headers = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${t}`,
      "Content-Type": "application/json",
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  return {
    ok: res.ok,
    status: res.status,
    msg: json?.error?.message || json?.error?.status || "",
    json,
  };
}

function shortFail(r) {
  const m = (r.msg || "").replace(/\s+/g, " ").slice(0, 160);
  return `fail:${r.status}:${m}`;
}

const t = await token();
console.log("token_ok", true);

// Resource Manager: confirm project
{
  for (const ref of [`projects/${PROJECT_ID}`, `projects/${PROJECT_NUMBER}`]) {
    const r = await call(t, "GET", `https://cloudresourcemanager.googleapis.com/v1/${ref}`);
    console.log(
      "crm_get",
      ref,
      r.ok ? `ok projectNumber=${r.json.projectNumber} id=${r.json.projectId}` : shortFail(r)
    );
  }
}

// Service Usage: enable identitytoolkit on both id and number
{
  for (const ref of [PROJECT_ID, PROJECT_NUMBER]) {
    const r = await call(
      t,
      "POST",
      `https://serviceusage.googleapis.com/v1/projects/${ref}/services/identitytoolkit.googleapis.com:enable`,
      {}
    );
    console.log("enable_identitytoolkit", ref, r.ok || r.status === 409 ? "ok" : shortFail(r));
  }
}

// Check service state
{
  for (const ref of [PROJECT_ID, PROJECT_NUMBER]) {
    const r = await call(
      t,
      "GET",
      `https://serviceusage.googleapis.com/v1/projects/${ref}/services/identitytoolkit.googleapis.com`
    );
    console.log("service_state", ref, r.ok ? r.json.state || "ok" : shortFail(r));
  }
}

await new Promise((r) => setTimeout(r, 2000));

// Firebase Management: get firebase project
{
  for (const ref of [PROJECT_ID, PROJECT_NUMBER]) {
    const r = await call(t, "GET", `https://firebase.googleapis.com/v1beta1/projects/${ref}`);
    console.log("firebase_project", ref, r.ok ? `ok number=${r.json.projectNumber}` : shortFail(r));
  }
}

// initializeAuth (Identity Platform — may require billing)
{
  for (const ref of [PROJECT_ID, PROJECT_NUMBER]) {
    const r = await call(
      t,
      "POST",
      `https://identitytoolkit.googleapis.com/v2/projects/${ref}/identityPlatform:initializeAuth`,
      {}
    );
    console.log(
      "initializeAuth",
      ref,
      r.ok || /ALREADY|already/i.test(r.msg) ? "ok" : shortFail(r)
    );
  }
}

// Alternate: Identity Toolkit projects.createConfig / default config bootstrap attempts
{
  for (const ref of [PROJECT_ID, PROJECT_NUMBER]) {
    const r = await call(
      t,
      "POST",
      `https://identitytoolkit.googleapis.com/admin/v2/projects/${ref}/config`,
      {
        signIn: { email: { enabled: true, passwordRequired: true } },
      }
    );
    console.log("create_config", ref, r.ok ? "ok" : shortFail(r));
  }
}

await new Promise((r) => setTimeout(r, 1500));

// GET config (both refs)
let cfg = null;
let cfgRef = null;
{
  for (const ref of [PROJECT_ID, PROJECT_NUMBER]) {
    const r = await call(
      t,
      "GET",
      `https://identitytoolkit.googleapis.com/admin/v2/projects/${ref}/config`
    );
    console.log("get_config", ref, r.ok ? "ok" : shortFail(r));
    if (r.ok && !cfg) {
      cfg = r.json;
      cfgRef = ref;
    }
  }
}

if (cfg && cfgRef) {
  const existing = Array.isArray(cfg.authorizedDomains) ? cfg.authorizedDomains : [];
  const merged = Array.from(new Set([...existing, ...domainsWanted]));
  const r = await call(
    t,
    "PATCH",
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${cfgRef}/config?updateMask=authorizedDomains`,
    { authorizedDomains: merged }
  );
  console.log("patch_domains", r.ok ? "ok" : shortFail(r));
  if (r.ok) console.log("domains_final", (r.json.authorizedDomains || []).join(","));

  const list = await call(
    t,
    "GET",
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${cfgRef}/defaultSupportedIdpConfigs`
  );
  console.log("list_idps", list.ok ? "ok" : shortFail(list));
  if (list.ok) {
    const configs = list.json.defaultSupportedIdpConfigs || [];
    const g = configs.find((c) => (c.name || "").includes("google.com"));
    console.log("google_idp", g ? `present enabled=${g.enabled}` : "missing");
  }
} else {
  console.log("AUTH_NOT_INITIALIZED", true);
  console.log("NEEDS_CONSOLE_GET_STARTED", true);
}

// final verify
{
  const r = await call(
    t,
    "GET",
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT_ID}/config`
  );
  console.log("verify", r.ok ? "FIXED" : `STILL_BROKEN:${r.status}:${(r.msg || "").slice(0, 120)}`);
  if (r.ok) console.log("verify_domains", (r.json.authorizedDomains || []).join(","));
}
