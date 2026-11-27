-- Module 6 base: coin ledger, plans (Premium / Plus), Boost, app config and test-mode purchases.
-- Coins can only be spent on Choosy features: there is no transfer or cash-out path anywhere.
-- D-017: until Google Play Billing exists, purchases run in test mode (app_config.test_payments).

-- ---------------------------------------------------------------------------
-- Config
-- ---------------------------------------------------------------------------
create table public.app_config (
  id boolean primary key default true check (id),
  test_payments boolean not null default true
);
insert into public.app_config default values;

alter table public.app_config enable row level security;
create policy app_config_read on public.app_config for select to authenticated using (true);
revoke all on public.app_config from anon, authenticated;
grant select on public.app_config to authenticated;
grant all on public.app_config to service_role;

-- Choosy's calendar day (India).
create function public.choosy_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (pg_catalog.now() at time zone 'Asia/Kolkata')::date;
$$;

-- ---------------------------------------------------------------------------
-- Coin ledger
-- ---------------------------------------------------------------------------
create table public.coin_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  delta integer not null check (delta <> 0),
  reason text not null check (reason in (
    'welcome', 'purchase', 'premium_monthly', 'invite',
    'unlock_media', 'extra_request', 'boost', 'refund', 'admin'
  )),
  ref_id uuid,
  note text,
  created_at timestamptz not null default now()
);
create index coin_ledger_user_idx on public.coin_ledger (user_id, created_at desc);
-- Welcome coins once per user.
create unique index coin_ledger_welcome_once on public.coin_ledger (user_id) where reason = 'welcome';

alter table public.coin_ledger enable row level security;
create policy coin_ledger_select_own on public.coin_ledger
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.coin_ledger from anon, authenticated;
grant select on public.coin_ledger to authenticated;
grant all on public.coin_ledger to service_role;

create function public.coin_balance(p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(delta), 0)::integer from public.coin_ledger where user_id = p_user;
$$;

-- Internal: spend coins atomically (locks the profile row). Raises NOT_ENOUGH_COINS.
create function public.spend_coins(p_user uuid, p_amount integer, p_reason text, p_ref uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
begin
  perform 1 from public.profiles where id = p_user for update;
  v_balance := public.coin_balance(p_user);
  if v_balance < p_amount then
    raise exception 'NOT_ENOUGH_COINS';
  end if;
  insert into public.coin_ledger (user_id, delta, reason, ref_id) values (p_user, -p_amount, p_reason, p_ref);
  return v_balance - p_amount;
end;
$$;

-- Internal: grant coins.
create function public.grant_coins(p_user uuid, p_amount integer, p_reason text, p_ref uuid default null, p_note text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.coin_ledger (user_id, delta, reason, ref_id, note) values (p_user, p_amount, p_reason, p_ref, p_note)
  on conflict do nothing;
$$;

-- ---------------------------------------------------------------------------
-- Plans
-- ---------------------------------------------------------------------------
create type public.plan as enum ('premium', 'plus');

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  plan public.plan not null,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  test_mode boolean not null default true,
  created_at timestamptz not null default now()
);
create index subscriptions_user_idx on public.subscriptions (user_id, expires_at desc);

alter table public.subscriptions enable row level security;
create policy subscriptions_select_own on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
grant all on public.subscriptions to service_role;

create function public.has_plan(p_user uuid, p_plan public.plan)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.subscriptions s
                  where s.user_id = p_user and s.plan = p_plan and s.expires_at > now());
$$;

-- ---------------------------------------------------------------------------
-- Boost (boys): show higher in feeds for 24 hours.
-- ---------------------------------------------------------------------------
create table public.boosts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  free_with_plus boolean not null default false,
  created_at timestamptz not null default now()
);
create index boosts_user_idx on public.boosts (user_id, ends_at desc);

alter table public.boosts enable row level security;
create policy boosts_select_own on public.boosts
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.boosts from anon, authenticated;
grant select on public.boosts to authenticated;
grant all on public.boosts to service_role;

create function public.is_boosted(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.boosts b where b.user_id = p_user and b.ends_at > now());
$$;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Balance, plans and recent history for the Coins and profile screens.
create function public.my_wallet()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'balance', public.coin_balance(auth.uid()),
    'premium_until', (select max(expires_at) from public.subscriptions where user_id = auth.uid() and plan = 'premium' and expires_at > now()),
    'plus_until', (select max(expires_at) from public.subscriptions where user_id = auth.uid() and plan = 'plus' and expires_at > now()),
    'boost_until', (select max(ends_at) from public.boosts where user_id = auth.uid() and ends_at > now()),
    'test_payments', (select test_payments from public.app_config),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('delta', delta, 'reason', reason, 'created_at', created_at) order by created_at desc)
        from (select delta, reason, created_at from public.coin_ledger
               where user_id = auth.uid() order by created_at desc limit 30) h), '[]'::jsonb)
  );
$$;

-- Test-mode coin purchase (frame 15b). Packs match frame 15.
create function public.test_buy_coins(p_pack text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_coins integer;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not (select test_payments from public.app_config) then raise exception 'PAYMENTS_UNAVAILABLE'; end if;
  v_coins := case p_pack when 'c50' then 50 when 'c110' then 110 when 'c300' then 300 end;
  if v_coins is null then raise exception 'UNKNOWN_PACK'; end if;
  perform public.grant_coins(v_uid, v_coins, 'purchase', null, 'test:' || p_pack);
  return public.my_wallet();
end;
$$;

-- Test-mode subscription (frames 16b, 33b): 30 days. Premium adds 50 coins.
create function public.test_subscribe(p_plan public.plan)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.user_role;
  v_from timestamptz;
  v_id uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not (select test_payments from public.app_config) then raise exception 'PAYMENTS_UNAVAILABLE'; end if;
  select role into v_role from public.profiles where id = v_uid;
  if (p_plan = 'premium' and v_role is distinct from 'girl') or (p_plan = 'plus' and v_role is distinct from 'boy') then
    raise exception 'PLAN_NOT_FOR_ROLE';
  end if;
  select greatest(now(), coalesce(max(expires_at), now())) into v_from
    from public.subscriptions where user_id = v_uid and plan = p_plan;
  insert into public.subscriptions (user_id, plan, starts_at, expires_at)
  values (v_uid, p_plan, v_from, v_from + interval '30 days')
  returning id into v_id;
  if p_plan = 'premium' then
    perform public.grant_coins(v_uid, 50, 'premium_monthly', v_id);
  end if;
  return public.my_wallet();
end;
$$;

-- Boost for 24 hours (frame 30). Plus includes one free Boost a week.
create function public.buy_boost()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_free boolean;
  v_from timestamptz;
  v_id uuid := gen_random_uuid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.role is distinct from 'boy' or v_profile.waitlist_status <> 'admitted' then raise exception 'BOOST_NOT_AVAILABLE'; end if;

  v_free := public.has_plan(v_uid, 'plus')
            and not exists (select 1 from public.boosts where user_id = v_uid and free_with_plus
                             and created_at > now() - interval '7 days');
  if not v_free then
    perform public.spend_coins(v_uid, 40, 'boost', v_id);
  end if;
  select greatest(now(), coalesce(max(ends_at), now())) into v_from from public.boosts where user_id = v_uid;
  insert into public.boosts (id, user_id, starts_at, ends_at, free_with_plus)
  values (v_id, v_uid, v_from, v_from + interval '24 hours', v_free);
  return public.my_wallet();
end;
$$;

revoke execute on function public.choosy_today() from public, anon;
grant execute on function public.choosy_today() to authenticated;
revoke execute on function public.coin_balance(uuid) from public, anon, authenticated;
revoke execute on function public.spend_coins(uuid, integer, text, uuid) from public, anon, authenticated;
revoke execute on function public.grant_coins(uuid, integer, text, uuid, text) from public, anon, authenticated;
revoke execute on function public.has_plan(uuid, public.plan) from public, anon, authenticated;
revoke execute on function public.is_boosted(uuid) from public, anon, authenticated;
revoke execute on function public.my_wallet() from public, anon;
revoke execute on function public.test_buy_coins(text) from public, anon;
revoke execute on function public.test_subscribe(public.plan) from public, anon;
revoke execute on function public.buy_boost() from public, anon;
grant execute on function public.my_wallet() to authenticated;
grant execute on function public.test_buy_coins(text) to authenticated;
grant execute on function public.test_subscribe(public.plan) to authenticated;
grant execute on function public.buy_boost() to authenticated;
