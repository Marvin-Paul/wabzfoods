-- Optional profiles.phone for checkout/profile autofill + admin Users column.
-- Live DB currently has: email, full_name, is_admin, created_at, points, addresses.
-- Idempotent. Paste into Supabase SQL Editor if you want stored phone numbers.

alter table public.profiles
  add column if not exists phone text;

alter table public.profiles
  add column if not exists points integer not null default 0;

alter table public.profiles
  add column if not exists addresses jsonb not null default '[]'::jsonb;
