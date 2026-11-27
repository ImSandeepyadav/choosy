-- RLS / privilege checks for public.profiles (migration 0001_profiles).
-- Run the whole file in the Supabase SQL editor. Everything is rolled back.
-- Any failed check raises an exception; success ends with
-- 'ALL PROFILES RLS CHECKS PASSED'.

begin;

-- Two fake users. handle_new_user creates their profiles rows.
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-4000-a000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-test-a@example.com', '{}', '{}', now(), now()),
  ('00000000-0000-4000-a000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'rls-test-b@example.com', '{}', '{}', now(), now());

do $$
begin
  if (select count(*) from public.profiles
      where id in ('00000000-0000-4000-a000-00000000000a', '00000000-0000-4000-a000-00000000000b')) <> 2 then
    raise exception 'FAIL: handle_new_user did not create both profiles';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- anon: no access at all
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

do $$
begin
  begin
    perform 1 from public.profiles limit 1;
    raise exception 'FAIL: anon can select from profiles';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_my_role('girl');
    raise exception 'FAIL: anon can call set_my_role';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

-- ---------------------------------------------------------------------------
-- User A
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-00000000000a","role":"authenticated"}';

do $$
declare
  v_name text;
  v_count int;
  v_row public.profiles;
  v_col text;
begin
  -- Can't see B.
  select count(*) into v_count from public.profiles where id = '00000000-0000-4000-a000-00000000000b';
  if v_count <> 0 then raise exception 'FAIL: user A can select user B''s profile'; end if;

  -- Sees only own row.
  select count(*) into v_count from public.profiles;
  if v_count <> 1 then raise exception 'FAIL: user A sees % rows, expected 1', v_count; end if;

  -- Can't update B (RLS filters the row).
  update public.profiles set first_name = 'Hacked' where id = '00000000-0000-4000-a000-00000000000b';
  get diagnostics v_count = row_count;
  if v_count <> 0 then raise exception 'FAIL: user A updated user B''s profile'; end if;

  -- Can update own first_name; it is trimmed.
  update public.profiles set first_name = '  Asha  ' where id = '00000000-0000-4000-a000-00000000000a'
  returning first_name into v_name;
  if v_name is distinct from 'Asha' then raise exception 'FAIL: own first_name update (got %)', v_name; end if;

  -- Protected columns can't be updated directly.
  foreach v_col in array array[
    'role = ''boy''',
    'verification_status = ''approved''',
    'waitlist_status = ''admitted''',
    'onboarding_step = ''done''',
    'is_banned = true'
  ] loop
    begin
      execute format('update public.profiles set %s where id = %L', v_col, '00000000-0000-4000-a000-00000000000a');
      raise exception 'FAIL: direct update allowed: %', v_col;
    exception when insufficient_privilege then null;
    end;
  end loop;

  -- No insert or delete.
  begin
    insert into public.profiles (id) values (gen_random_uuid());
    raise exception 'FAIL: user A can insert into profiles';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.profiles where id = '00000000-0000-4000-a000-00000000000a';
    raise exception 'FAIL: user A can delete from profiles';
  exception when insufficient_privilege then null;
  end;

  -- Under 18 is rejected; 18+ is accepted.
  begin
    update public.profiles set birth_date = (current_date - interval '17 years')::date
     where id = '00000000-0000-4000-a000-00000000000a';
    raise exception 'FAIL: underage birth_date accepted';
  exception when raise_exception then
    if sqlerrm <> 'UNDERAGE' then raise; end if;
  end;
  update public.profiles set birth_date = (current_date - interval '20 years')::date
   where id = '00000000-0000-4000-a000-00000000000a';

  -- set_my_role works once.
  v_row := public.set_my_role('girl');
  if v_row.role <> 'girl' or v_row.onboarding_step <> 'verify' or v_row.waitlist_status <> 'not_applicable' then
    raise exception 'FAIL: set_my_role(girl) result: role=%, step=%, waitlist=%',
      v_row.role, v_row.onboarding_step, v_row.waitlist_status;
  end if;

  begin
    perform public.set_my_role('boy');
    raise exception 'FAIL: second set_my_role call succeeded';
  exception when raise_exception then
    if sqlerrm <> 'ROLE_LOCKED' then raise; end if;
  end;
end $$;

reset role;

-- ---------------------------------------------------------------------------
-- User B: boy goes on the waitlist
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-a000-00000000000b","role":"authenticated"}';

do $$
declare
  v_row public.profiles;
begin
  v_row := public.set_my_role('boy');
  if v_row.role <> 'boy' or v_row.waitlist_status <> 'waiting' or v_row.onboarding_step <> 'verify' then
    raise exception 'FAIL: set_my_role(boy) result: role=%, step=%, waitlist=%',
      v_row.role, v_row.onboarding_step, v_row.waitlist_status;
  end if;
end $$;

reset role;

-- ---------------------------------------------------------------------------
-- Role lock also holds for the table owner without a service_role JWT.
-- ---------------------------------------------------------------------------
set local request.jwt.claims = '{}';

do $$
begin
  begin
    update public.profiles set role = 'girl' where id = '00000000-0000-4000-a000-00000000000b';
    raise exception 'FAIL: role changed without service_role';
  exception when raise_exception then
    if sqlerrm <> 'ROLE_LOCKED' then raise; end if;
  end;
end $$;

-- service_role may change it (support).
set local request.jwt.claims = '{"role":"service_role"}';
update public.profiles set role = 'girl' where id = '00000000-0000-4000-a000-00000000000b';

do $$ begin raise notice 'ALL PROFILES RLS CHECKS PASSED'; end $$;
select 'ALL PROFILES RLS CHECKS PASSED' as result;

rollback;
