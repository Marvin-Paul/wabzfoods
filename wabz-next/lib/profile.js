import { supabase } from "@/lib/supabaseClient";

// Create (or update) a profile row the first time a Firebase user signs in.
// The client can never set is_admin — only the /api/admin/promote route can.
export async function ensureProfile(user) {
  if (!user?.email) return null;
  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      {
        email: user.email,
        full_name: user.displayName || user.email.split("@")[0],
      },
      { onConflict: "email" }
    )
    .select("is_admin")
    .single();
  if (error) return null;
  return data;
}

// Returns true when the given email belongs to an admin account.
export async function isAdminEmail(email) {
  if (!email) return false;
  const { data, error } = await supabase
    .from("profiles")
    .select("is_admin")
    .eq("email", email)
    .maybeSingle();
  return !error && data?.is_admin === true;
}
