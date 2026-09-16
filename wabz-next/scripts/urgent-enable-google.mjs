/**
 * Enable Google IdP + re-verify Auth config. No secrets printed.
 */
import fs from "fs";
import path from "path";
import { createSign } from "crypto";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROJECT = "wabzfoods-d178b";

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
  return {
    ok: res.ok,
    status: res.status,
    msg: json?.error?.message || "",
    json,
  };
}

const t = await token();

// Verify config
{
  const r = await call(
    t,
    "GET",
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/config`
  );
  console.log("get_config", r.ok ? "ok" : `fail:${r.status}:${r.msg}`);
  if (r.ok) {
    console.log("domains", (r.json.authorizedDomains || []).join(","));
    console.log("signIn", JSON.stringify(r.json.signIn || {}).slice(0, 200));
  }
}

// List IdPs
{
  const r = await call(
    t,
    "GET",
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/defaultSupportedIdpConfigs`
  );
  console.log("list_idps", r.ok ? "ok" : `fail:${r.status}:${r.msg}`);
  console.log("idps_raw_keys", Object.keys(r.json || {}).join(","));
  const configs = r.json.defaultSupportedIdpConfigs || [];
  console.log("idp_count", configs.length);
  for (const c of configs) {
    console.log("idp", c.name, "enabled=" + c.enabled);
  }
}

// Try Firebase web apps / oauth client discovery
{
  const fb = await call(t, "GET", `https://firebase.googleapis.com/v1beta1/projects/${PROJECT}`);
  console.log("firebase_project", fb.ok ? "ok" : `fail:${fb.status}:${fb.msg}`);
  if (fb.ok) console.log("projectNumber", fb.json.projectNumber || "(none)");

  const apps = await call(
    t,
    "GET",
    `https://firebase.googleapis.com/v1beta1/projects/${PROJECT}/webApps`
  );
  console.log("web_apps", apps.ok ? "ok" : `fail:${apps.status}:${apps.msg}`);
  const appList = apps.json?.apps || [];
  console.log("web_apps_count", appList.length);

  if (appList[0]?.name) {
    const cfg = await call(
      t,
      "GET",
      `https://firebase.googleapis.com/v1beta1/${appList[0].name}/config`
    );
    console.log("web_app_config", cfg.ok ? "ok" : `fail:${cfg.status}:${cfg.msg}`);
    // Do not print api keys in full if present — just whether oauth exists
    if (cfg.ok) {
      console.log(
        "web_config_keys",
        Object.keys(cfg.json)
          .filter((k) => !/key|secret/i.test(k))
          .join(",")
      );
    }
  }
}

// Try enable Google via create without secret (expect fail)
{
  // Look for OAuth clients via Google API
  const clients = await call(
    t,
    "GET",
    `https://oauth2.googleapis.com/v1/projects/${PROJECT}` // likely wrong
  );
  // Skip

  // Try Identity Toolkit create with empty body fields that Firebase console uses
  // Actually need clientId from Google Cloud credentials

  // Alternative: PATCH signIn providers if there's a google field (there isn't usually)

  // Try defaultSupportedIdpConfigs/google.com GET
  const g = await call(
    t,
    "GET",
    `https://identitytoolkit.googleapis.com/admin/v2/projects/${PROJECT}/defaultSupportedIdpConfigs/google.com`
  );
  console.log("get_google_idp", g.ok ? "ok" : `fail:${g.status}:${g.msg}`);
}

// Public client verify
{
  const keyLine = text.split(/\r?\n/).find((l) => l.startsWith("NEXT_PUBLIC_FIREBASE_API_KEY="));
  const key = keyLine ? keyLine.split("=")[1].trim() : "";
  if (key) {
    const res = await fetch(
      `https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig?key=${key}`
    );
    const j = await res.json();
    console.log("public_config", res.ok ? "ok" : `fail:${res.status}:${j.error?.message || ""}`);
    if (res.ok) {
      console.log("public_authorizedDomains", (j.authorizedDomains || []).join(","));
      console.log(
        "public_idpConfig",
        Array.isArray(j.idpConfig) ? j.idpConfig.map((x) => x.provider).join(",") : "(none)"
      );
    }
  }
}

console.log("GOOGLE_NEEDS_CONSOLE", true);
