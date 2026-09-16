-- Apply in Supabase SQL editor (project apnxvhjlpahiepwntpmn) if not already applied.
-- Allows service-role promote/bootstrap while locking is_admin for anon clients.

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
