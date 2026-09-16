import { supabase } from "@/lib/supabaseClient";

function normalizeEmail(email) {
  return String(email || "")
    .trim()
    .toLowerCase();
}

// Create (or refresh) a profile row the first time a Firebase user signs in.
// The client can never set is_admin — only the /api/admin/promote route can
// (and the profiles_lock_is_admin trigger keeps the flag immutable via anon).
export async function ensureProfile(user) {
  if (!user?.email) return null;
  const email = normalizeEmail(user.email);
  const fullName = user.displayName || email.split("@")[0];

  // Prefer update-by-ilike so mixed-case legacy rows still match, then insert.
  const { data: existing } = await supabase
    .from("profiles")
    .select("is_admin, email, full_name")
    .ilike("email", email)
    .maybeSingle();

  if (existing) {
    // Normalize stored email to lowercase; never send is_admin from the client.
    const { data, error } = await supabase
      .from("profiles")
      .update({ full_name: fullName, email })
      .ilike("email", email)
      .select("is_admin")
      .maybeSingle();
    if (error) return existing;
    return data || existing;
  }

  const { data, error } = await supabase
    .from("profiles")
    .insert({ email, full_name: fullName })
    .select("is_admin")
    .single();
  if (error) {
    const { data: again } = await supabase
      .from("profiles")
      .select("is_admin")
      .ilike("email", email)
      .maybeSingle();
    return again;
  }
  return data;
}

// Returns true when the given email belongs to an admin account.
export async function isAdminEmail(email) {
  if (!email) return false;
  const { data, error } = await supabase
    .from("profiles")
    .select("is_admin")
    .ilike("email", normalizeEmail(email))
    .maybeSingle();
  return !error && data?.is_admin === true;
}
