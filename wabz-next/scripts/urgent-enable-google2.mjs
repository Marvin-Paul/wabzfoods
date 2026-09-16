/**
 * Try enable Google IdP using OAuth clients for project number. No secrets printed.
 */
import fs from "fs";
import path from "path";
import { createSign } from "crypto";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROJECT = "wabzfoods-d178b";
const PROJECT_NUMBER = "270272164846";

const text = fs.readFileSync(path.join(root, ".env.local"), "utf8");
const line = text.split(/\r?\n/).find((l) => l.startsWith("FIREBASE_SERVICE_ACCOUNT="));
let raw = line.slice("FIREBASE_SERVICE_ACCOUNT=".length).trim();
const sa = JSON.parse(raw);
sa.private_key = String(sa.private_key).replace(/\\n/g, "\n");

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
  if (!json.access_token) throw new Error("token_fail");
  return json.access_token;
}

async function call(t, method, url, body) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${t}`,
      "Content-Type": "application/json",
      "X-Goog-User-Project": PROJECT,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text.slice(0, 300) };
  }
  return { ok: res.ok, status: res.status, msg: json?.error?.message || "", json };
}

const t = await token();

const urls = [
  `https://clientauthconfig.googleapis.com/v1/projects/${PROJECT_NUMBER}/clients?pageSize=100`,
  `https://clientauthconfig.googleapis.com/v1/clients?project=${PROJECT_NUMBER}`,
  `https://www.googleapis.com/oauth2/v1/certs`, // sanity
];

let webClientId = null;
let webClientSecret = null;

for (const url of urls.slice(0, 2)) {
  const r = await call(t, "GET", url);
  console.log("oauth_list", r.status, r.msg || "ok", url.includes("clients") ? "clients" : "");
  const list = r.json.client || r.json.clients || r.json.items || [];
  console.log("oauth_count", Array.isArray(list) ? list.length : 0);
  if (Array.isArray(list)) {
    for (const c of list) {
      const type = c.clientType || c.type || c.client_type || "";
      const id = c.clientId || c.client_id || "";
      const secret = c.clientSecret || c.secret || c.client_secret || "";
      console.log(
        "oauth_client",
        `type=${type}`,
        `id_prefix=${String(id).slice(0, 20)}`,
        `has_secret=${!!secret}`
      );
      if (!webClientId && id && (/web/i.test(String(type)) || String(type) === "3" || type === 3)) {
        webClientId = id;
        webClientSecret = secret || null;
      }
      if (!webClientId && id.includes(".apps.googleusercontent.com")) {
        webClientId = id;
        webClientSecret = secret || null;
      }
    }
  }
}

// Also try without X-Goog-User-Project via bare fetch
{
  const res = await fetch(
    `https://clientauthconfig.googleapis.com/v1/projects/${PROJECT_NUMBER}/clients?pageSize=100`,
    { headers: { Authorization: `Bearer ${t}` } }
  );
  const j = await res.json();
  console.log(
    "oauth_no_quota_header",
    res.status,
    j.error?.message || `count=${(j.client || []).length}`
  );
  const list = j.client || [];
  for (const c of list) {
    const id = c.clientId || "";
    const secret = c.clientSecret || "";
    const type = c.clientType || c.type || "";
    console.log("c2", `type=${type}`, `id_prefix=${id.slice(0, 20)}`, `has_secret=${!!secret}`);
    if (id && !webClientId) {
      webClientId = id;
      webClientSecret = secret || null;
    }
  }
}

if (webClientId && webClientSecret) {
  const create = await call(
    t,
    "POST",
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/defaultSupportedIdpConfigs?idpId=google.com`,
    { enabled: true, clientId: webClientId, clientSecret: webClientSecret }
  );
  console.log("google_create", create.ok ? "ok" : `fail:${create.status}:${create.msg}`);
} else if (webClientId) {
  console.log("have_client_id_no_secret", true);
  const create = await call(
    t,
    "POST",
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/defaultSupportedIdpConfigs?idpId=google.com`,
    { enabled: true, clientId: webClientId, clientSecret: " " }
  );
  console.log("google_create", create.ok ? "ok" : `fail:${create.status}:${create.msg}`);
} else {
  console.log("no_oauth_client_via_api", true);
}

// Final public check
const keyLine = text.split(/\r?\n/).find((l) => l.startsWith("NEXT_PUBLIC_FIREBASE_API_KEY="));
const key = keyLine ? keyLine.split("=")[1].trim() : "";
const pr = await fetch(
  `https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig?key=${key}`
);
const pj = await pr.json();
console.log("public_ok", pr.ok);
console.log("public_domains_ok", (pj.authorizedDomains || []).includes("wabzfoods.vercel.app"));
console.log(
  "public_google",
  Array.isArray(pj.idpConfig) && pj.idpConfig.some((x) => /google/i.test(x.provider || ""))
);
