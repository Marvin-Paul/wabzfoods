-- ═══════════════════════════════════════════════════════════════════
-- Wabz Foods — ONE-PASTE apply for live project apnxvhjlpahiepwntpmn
-- Idempotent. Safe to re-run. Does not drop data.
--
-- HOW TO APPLY (CLI link failed for this account — paste once):
--   1. Open https://supabase.com/dashboard/project/apnxvhjlpahiepwntpmn/sql/new
--   2. Paste this entire file
--   3. Click Run
--
-- Includes:
--   * 20260328_backend_harden.sql (whatsapp, promo_codes, claim_promo_code,
--     status_updated_at + trigger)
--   * Remaining setup.sql pieces (profiles is_admin lock, orders realtime)
--   * Phone default alignment with WhatsApp +256750260654
-- ═══════════════════════════════════════════════════════════════════

-- 1. site_settings.whatsapp + phone alignment
alter table public.site_settings
  add column if not exists whatsapp text not null default '256750260654';

update public.site_settings
set whatsapp = '256750260654'
where id = 1 and (whatsapp is null or whatsapp = '');

update public.site_settings
set phone = '+256750260654'
where id = 1
  and (phone is null or phone = '' or phone = '+256 700 123 456');

-- 2. promo_codes
create table if not exists public.promo_codes (
  code           text primary key,
  discount_type  text not null default 'percent',
  discount_value numeric not null default 0,
  min_order      numeric not null default 0,
  max_discount   numeric,
  active         boolean not null default true,
  expires_at     timestamptz,
  max_uses       integer,
  used_count     integer not null default 0,
  created_at     timestamptz not null default now()
);

alter table public.promo_codes enable row level security;

drop policy if exists "promo_codes anon select" on public.promo_codes;
create policy "promo_codes anon select"
  on public.promo_codes for select
  to anon, authenticated
  using (true);

drop policy if exists "promo_codes auth write" on public.promo_codes;
create policy "promo_codes auth write"
  on public.promo_codes for all
  to authenticated
  using (true) with check (true);

insert into public.promo_codes (code, discount_type, discount_value, min_order)
values
  ('WELCOME10', 'percent', 10, 20000),
  ('FREEDEL5', 'flat', 5000, 15000)
on conflict (code) do nothing;

create or replace function public.claim_promo_code(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.promo_codes
  set used_count = coalesce(used_count, 0) + 1
  where upper(code) = upper(trim(p_code))
    and active = true
    and (expires_at is null or expires_at > now())
    and (max_uses is null or used_count < max_uses);
end;
$$;

revoke all on function public.claim_promo_code(text) from public;
grant execute on function public.claim_promo_code(text) to anon, authenticated;

-- 3. orders.status_updated_at — column + backfill + auto-touch
alter table public.orders add column if not exists status_updated_at timestamptz;

update public.orders
set status_updated_at = coalesce(status_updated_at, created_at, now())
where status_updated_at is null;

create or replace function public.orders_touch_status_updated_at()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.status_updated_at := coalesce(new.status_updated_at, now());
  elsif tg_op = 'INSERT' and new.status_updated_at is null then
    new.status_updated_at := coalesce(new.created_at, now());
  end if;
  return new;
end;
$$;

drop trigger if exists orders_touch_status_updated_at on public.orders;
create trigger orders_touch_status_updated_at
  before insert or update of status on public.orders
  for each row execute function public.orders_touch_status_updated_at();

-- 4. profiles.is_admin lock (service_role may change; anon/authenticated cannot)
create or replace function public.profiles_lock_is_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') = 'service_role' then
    return new;
  end if;
  new.is_admin := old.is_admin;
  return new;
end;
$$;

drop trigger if exists profiles_lock_is_admin on public.profiles;
create trigger profiles_lock_is_admin
  before update on public.profiles
  for each row execute function public.profiles_lock_is_admin();

-- 5. Realtime publication for live order tracking
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'orders'
     )
  then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

-- 6. Menu dietary tags (if missing on older DBs)
alter table public.food_items add column if not exists dietary text[] not null default '{}';
alter table public.food_items add column if not exists spice_level text;
