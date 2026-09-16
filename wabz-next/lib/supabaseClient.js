import { createClient } from "@supabase/supabase-js";

// Prefer env (set in .env.local). Fallbacks match project apnxvhjlpahiepwntpmn
// so local builds still work if public vars are missing — never put the
// service_role key here.
const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://apnxvhjlpahiepwntpmn.supabase.co";
const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFwbnh2aGpscGFoaWVwd250cG1uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzcyMTY0MDAsImV4cCI6MjA5Mjc5MjQwMH0.7GX9Pt-gW43fkoiTytFGIhzkfUnQI9H9iK4YyiBawbM";

// Auth now lives in Firebase (see lib/firebaseClient.js). Supabase is used only
// as a database via the anon key, so we must NOT persist/restore a Supabase
// session — a leftover token from the old Supabase Auth would be attached to
// requests and cause 401s. Storage is stubbed out so no stale session is ever
// read (persistSession: false alone still restores one from localStorage).
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
  },
});
