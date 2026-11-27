-- 0001_profiles: enums, public.profiles, triggers, RLS, grants, set_my_role RPC.
-- D-003 role is chosen once; D-004 18+ enforced here; D-007 explicit minimum grants.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('girl', 'boy');
create type public.verification_status as enum ('not_started', 'pending', 'approved', 'rejected');
create type public.waitlist_status as enum ('not_applicable', 'waiting', 'admitted');
create type public.onboarding_step as enum ('role', 'verify', 'profile', 'voice', 'video', 'done');

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role,
  first_name text check (first_name is null or char_length(first_name) between 1 and 30),
  birth_date date,
  city text,
  area text,
  verification_status public.verification_status not null default 'not_started',
  waitlist_status public.waitlist_status not null default 'not_applicable',
  onboarding_step public.onboarding_step not null default 'role',
  is_banned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'One row per auth user. Created by handle_new_user.';

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- New auth user -> empty profile row.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Trims first_name, enforces 18+ (D-004) and the role lock (D-003).
create function public.validate_profile()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.first_name is not null then
    new.first_name := pg_catalog.btrim(new.first_name);
  end if;

  if new.birth_date is not null
     and new.birth_date > (current_date - interval '18 years')::date then
    raise exception 'UNDERAGE';
  end if;

  if tg_op = 'UPDATE'
     and old.role is not null
     and new.role is distinct from old.role
     and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'ROLE_LOCKED';
  end if;

  return new;
end;
$$;

create trigger profiles_validate
  before insert or update on public.profiles
  for each row execute function public.validate_profile();

-- Trigger functions are never called directly.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.validate_profile() from public, anon, authenticated;

-- Backfill users that signed up before this migration.
insert into public.profiles (id)
select u.id from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- RLS and privileges (D-007)
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- No insert / delete policies or grants for users. anon gets nothing.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (first_name, birth_date, city, area) on public.profiles to authenticated;
grant all on public.profiles to service_role;

-- ---------------------------------------------------------------------------
-- RPC: set_my_role (once only)
-- ---------------------------------------------------------------------------
create function public.set_my_role(p_role public.user_role)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select * into v_profile from public.profiles where id = v_uid for update;
  if not found then
    raise exception 'PROFILE_NOT_FOUND';
  end if;
  if v_profile.role is not null then
    raise exception 'ROLE_LOCKED';
  end if;

  update public.profiles
     set role = p_role,
         onboarding_step = 'verify',
         waitlist_status = case when p_role = 'boy'
                                then 'waiting'::public.waitlist_status
                                else 'not_applicable'::public.waitlist_status end
   where id = v_uid
  returning * into v_profile;

  return v_profile;
end;
$$;

revoke execute on function public.set_my_role(public.user_role) from public, anon;
grant execute on function public.set_my_role(public.user_role) to authenticated;
