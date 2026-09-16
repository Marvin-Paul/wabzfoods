import { createClient } from "@supabase/supabase-js";

/**
 * Server-only Supabase clients. Never import this from client components.
 * URL/anon come from NEXT_PUBLIC_*; service role stays in SUPABASE_SERVICE_ROLE_KEY.
 */

export function getSupabaseUrl() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not configured");
  }
  return url;
}

export function createServiceClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  }
  return createClient(getSupabaseUrl(), serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createAnonServerClient() {
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!anon) {
    throw new Error("NEXT_PUBLIC_SUPABASE_ANON_KEY is not configured");
  }
  return createClient(getSupabaseUrl(), anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
