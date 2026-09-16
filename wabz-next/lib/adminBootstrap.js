/** Server-only helpers for first-admin / allowlist bootstrap. */

export function parseBootstrapEmails(raw = process.env.ADMIN_BOOTSTRAP_EMAILS) {
  return String(raw || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isBootstrapEmail(email, raw = process.env.ADMIN_BOOTSTRAP_EMAILS) {
  const normalized = String(email || "")
    .trim()
    .toLowerCase();
  if (!normalized) return false;
  return parseBootstrapEmails(raw).includes(normalized);
}
