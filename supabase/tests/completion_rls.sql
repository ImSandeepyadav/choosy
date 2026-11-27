-- RLS / RPC checks for the completion pass (migration *_completion).
-- Run the whole file against the linked database. Everything is rolled back.
-- Any failed check raises an exception; success ends with
-- 'ALL COMPLETION CHECKS PASSED'.
--
-- Test users (all cmp-test-*@example.com) live in Noida, which no real user may use
-- (checked below), so feed assertions are unaffected by real data.
--   Account deletion: gd Divya (deletes her account), bd Deepak (her partner), gx Kavya (his other friend)
--   Storage:          gs Sana (deletes her own files; gx is the other folder)
--   Review details:   br Kunal (selfie, voice and video intros, rejected 'Blurry')
--   Invites:          gi Isha (inviter), gn Neha (invitee), ga Anu (already verified),
--                     gb Bina (inviter, later banned), gm Mona (her invitee), gp Pia (tries a banned code)
--   Unread:           gu Uma, bu Uday (live)
--   Rate limits:      gr Rita, brl Ravi (live)
--   Languages:        gl Lata (girl finishing her profile), bl1 Lakshay (punjabi, hindi),
--                     bl2 Manish (english), bl3 Nitin (no languages); all three boys live
--   Old save_profile: bo Om (boy at the profile step)
--   Plus voices:      bp Pranav

begin;

-- Helper: test user name -> fixed id.
create function pg_temp.u(p_name text) returns uuid language plpgsql immutable as $$
declare
  v_suffix text := case p_name
    when 'gd' then '01' when 'bd' then '02' when 'gx' then '03' when 'gs' then '04'
    when 'br' then '05' when 'gi' then '06' when 'gn' then '07' when 'ga' then '08'
    when 'gb' then '09' when 'gm' then '0a' when 'gp' then '0b' when 'gu' then '0c'
    when 'bu' then '0d' when 'gr' then '0e' when 'brl' then '0f' when 'gl' then '10'
    when 'bl1' then '11' when 'bl2' then '12' when 'bl3' then '13' when 'bo' then '14'
    when 'bp' then '15' end;
begin
  if v_suffix is null then raise exception 'unknown test user %', p_name; end if;
  return ('00000000-0000-4000-d000-0000000000' || v_suffix)::uuid;
end $$;

-- Fake users. Profiles come from handle_new_user.
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select pg_temp.u(n), '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
       'cmp-test-' || n || '@example.com', '{}'::jsonb, '{}'::jsonb, now(), now()
  from unnest(array['gd', 'bd', 'gx', 'gs', 'br', 'gi', 'gn', 'ga', 'gb', 'gm', 'gp',
                    'gu', 'bu', 'gr', 'brl', 'gl', 'bl1', 'bl2', 'bl3', 'bo', 'bp']) n;

-- Helper: act as a user.
create function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
end $$;

-- Helper: pretend a file was uploaded (as the table owner, bypassing storage RLS).
create function pg_temp.fake_upload(p_bucket text, p_path text) returns void language plpgsql as $$
begin
  insert into storage.objects (bucket_id, name, owner_id) values (p_bucket, p_path, split_part(p_path, '/', 1));
end $$;

-- Helper: expect an error whose message contains p_expect.
create function pg_temp.expect_error(p_sql text, p_expect text, p_label text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if position(p_expect in sqlerrm) = 0 and sqlstate <> p_expect then
      raise exception 'FAIL: % (got % / %)', p_label, sqlstate, sqlerrm;
    end if;
    return;
  end;
  raise exception 'FAIL: % (no error)', p_label;
end $$;

-- Helpers: remember an id / a text created during the run (transaction-local setting) and read it back.
create function pg_temp.keep(p_key text, p_val uuid) returns void language plpgsql as $$
begin
  if p_val is null then raise exception 'FAIL: nothing to remember for %', p_key; end if;
  perform set_config('cmp.' || p_key, p_val::text, true);
end $$;

create function pg_temp.v(p_key text) returns uuid language sql stable as $$
  select current_setting('cmp.' || p_key)::uuid;
$$;

create function pg_temp.keep_text(p_key text, p_val text) returns void language plpgsql as $$
begin
  if p_val is null then raise exception 'FAIL: nothing to remember for %', p_key; end if;
  perform set_config('cmp.' || p_key, p_val, true);
end $$;

create function pg_temp.vt(p_key text) returns text language sql stable as $$
  select current_setting('cmp.' || p_key);
$$;

grant execute on function pg_temp.act_as(uuid) to authenticated, anon;
grant execute on function pg_temp.expect_error(text, text, text) to authenticated, anon;
grant execute on function pg_temp.u(text) to authenticated, anon;
grant execute on function pg_temp.keep(text, uuid) to authenticated;
grant execute on function pg_temp.v(text) to authenticated;
grant execute on function pg_temp.keep_text(text, text) to authenticated;
grant execute on function pg_temp.vt(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Setup (as postgres)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from public.profiles p join auth.users u on u.id = p.id
              where p.city = 'Noida' and u.email not like 'cmp-test-%') then
    raise exception 'FAIL: a real user lives in Noida; pick another test city';
  end if;
end $$;

create function pg_temp.setup_girl(p_user text, p_name text, p_verified boolean,
                                   p_step public.onboarding_step default 'done')
returns void language plpgsql as $$
declare
  v_uid uuid := pg_temp.u(p_user);
begin
  update public.profiles
     set role = 'girl', first_name = p_name, birth_date = '2000-02-02', city = 'Noida', area = 'Sector 18',
         looking_for = array['gym', 'chatting'],
         verification_status = (case when p_verified then 'approved' else 'pending' end)::public.verification_status,
         waitlist_status = 'not_applicable', onboarding_step = p_step,
         onboarded_at = case when p_step = 'done' then now() end
   where id = v_uid;
  perform pg_temp.fake_upload('profile-media', v_uid || '/p1.jpg');
  insert into public.profile_media (user_id, kind, storage_path) values (v_uid, 'photo', v_uid || '/p1.jpg');
end $$;

-- p_live: admitted, approved and with an approved voice intro (shows in feeds).
create function pg_temp.setup_boy(p_user text, p_name text, p_live boolean,
                                  p_step public.onboarding_step default 'done')
returns void language plpgsql as $$
declare
  v_uid uuid := pg_temp.u(p_user);
begin
  update public.profiles
     set role = 'boy', first_name = p_name, birth_date = '1999-05-05', city = 'Noida', area = 'Sector 62',
         good_for = array['gym', 'trek'],
         verification_status = (case when p_step = 'done' then 'approved' else 'pending' end)::public.verification_status,
         waitlist_status = (case when p_live then 'admitted' else 'waiting' end)::public.waitlist_status,
         admitted_at = case when p_live then now() end,
         onboarding_step = p_step,
         onboarded_at = case when p_step = 'done' then now() end
   where id = v_uid;
  for i in 1..3 loop
    perform pg_temp.fake_upload('profile-media', v_uid || '/p' || i || '.jpg');
    insert into public.profile_media (user_id, kind, storage_path, position)
    values (v_uid, 'photo', v_uid || '/p' || i || '.jpg', i - 1);
  end loop;
  if p_live then
    perform pg_temp.fake_upload('voice-intros', v_uid || '/intro.m4a');
    insert into public.voice_intros (user_id, question, storage_path, duration_ms, status, created_at)
    values (v_uid, 'What do your friends remember you for?', v_uid || '/intro.m4a', 12000, 'approved',
            now() - interval '30 days');
  end if;
end $$;

select pg_temp.setup_girl('gd', 'Divya', true);
select pg_temp.setup_boy('bd', 'Deepak', false);
select pg_temp.setup_girl('gx', 'Kavya', true);
select pg_temp.setup_girl('gs', 'Sana', true);
select pg_temp.setup_boy('br', 'Kunal', false);
select pg_temp.setup_girl('gi', 'Isha', true);
select pg_temp.setup_girl('gn', 'Neha', false);
select pg_temp.setup_girl('ga', 'Anu', true);
select pg_temp.setup_girl('gb', 'Bina', true);
select pg_temp.setup_girl('gm', 'Mona', false);
select pg_temp.setup_girl('gp', 'Pia', false);
select pg_temp.setup_girl('gu', 'Uma', true);
select pg_temp.setup_boy('bu', 'Uday', true);
select pg_temp.setup_girl('gr', 'Rita', true);
select pg_temp.setup_boy('brl', 'Ravi', true);
select pg_temp.setup_girl('gl', 'Lata', false, 'profile');
select pg_temp.setup_boy('bl1', 'Lakshay', true);
select pg_temp.setup_boy('bl2', 'Manish', true);
select pg_temp.setup_boy('bl3', 'Nitin', true);
select pg_temp.setup_boy('bo', 'Om', false, 'profile');
select pg_temp.setup_boy('bp', 'Pranav', false);

do $$
begin
  if not (public.boy_is_live(pg_temp.u('bu')) and public.boy_is_live(pg_temp.u('brl'))
          and public.boy_is_live(pg_temp.u('bl1')) and public.boy_is_live(pg_temp.u('bl2'))
          and public.boy_is_live(pg_temp.u('bl3'))) then
    raise exception 'FAIL: setup boys are not live';
  end if;
  if public.boy_is_live(pg_temp.u('bd')) or public.boy_is_live(pg_temp.u('bp')) then
    raise exception 'FAIL: setup — boys without an approved intro count as live';
  end if;
  -- The old 6-parameter save_profile and 4-parameter discover_feed are gone (no ambiguous overloads).
  if (select count(*) from pg_proc where proname = 'save_profile' and pronamespace = 'public'::regnamespace) <> 1
     or (select count(*) from pg_proc where proname = 'discover_feed' and pronamespace = 'public'::regnamespace) <> 1 then
    raise exception 'FAIL: more than one save_profile / discover_feed overload';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. delete_my_account: the user and every row about them go; the partner's other data stays
-- ---------------------------------------------------------------------------
with f as (insert into public.friendships (girl_id, boy_id, level) values (pg_temp.u('gd'), pg_temp.u('bd'), 3) returning id)
select pg_temp.keep('f_del', (select id from f));
with f as (insert into public.friendships (girl_id, boy_id) values (pg_temp.u('gx'), pg_temp.u('bd')) returning id)
select pg_temp.keep('f_keep', (select id from f));

insert into public.messages (friendship_id, sender_id, kind, body, visible_to)
values (pg_temp.v('f_del'), pg_temp.u('gd'), 'text', 'Hi from Divya', null),
       (pg_temp.v('f_del'), pg_temp.u('bd'), 'text', 'Hi from Deepak', null),
       (pg_temp.v('f_del'), null, 'system', 'Deepak viewed your photo', pg_temp.u('gd')),
       (pg_temp.v('f_keep'), pg_temp.u('bd'), 'text', 'Hi Kavya', null),
       (pg_temp.v('f_keep'), pg_temp.u('gx'), 'text', 'Hi Deepak', null);
select public.grant_coins(pg_temp.u('gd'), 30, 'welcome');
select public.grant_coins(pg_temp.u('gd'), 25, 'admin');
select public.grant_coins(pg_temp.u('bd'), 30, 'welcome');
insert into public.profile_tags (giver_id, receiver_id, tag)
values (pg_temp.u('gd'), pg_temp.u('bd'), 'respectful'),
       (pg_temp.u('gx'), pg_temp.u('bd'), 'funny');
insert into public.reports (reporter_id, reported_id, friendship_id, reason)
values (pg_temp.u('gd'), pg_temp.u('bd'), pg_temp.v('f_del'), 'other'),
       (pg_temp.u('bd'), pg_temp.u('gd'), pg_temp.v('f_del'), 'abuse'),
       (pg_temp.u('gx'), pg_temp.u('bd'), pg_temp.v('f_keep'), 'other');
insert into public.blocks (blocker_id, blocked_id) values (pg_temp.u('gd'), pg_temp.u('gx'));
select pg_temp.fake_upload('verification', pg_temp.u('gd') || '/selfie.jpg');
insert into public.verification_submissions (user_id, selfie_path)
values (pg_temp.u('gd'), pg_temp.u('gd') || '/selfie.jpg');
update public.profiles set invited_by = pg_temp.u('gd') where id = pg_temp.u('bd');

-- Everything to be deleted is really there first.
do $$
declare
  v_gd uuid := pg_temp.u('gd');
begin
  if (select count(*) from public.friendships where v_gd in (girl_id, boy_id)) <> 1
     or (select count(*) from public.messages where friendship_id = pg_temp.v('f_del')) <> 3
     or (select count(*) from public.coin_ledger where user_id = v_gd) <> 2
     or (select count(*) from public.profile_tags where giver_id = v_gd) <> 1
     or (select count(*) from public.reports where v_gd in (reporter_id, reported_id)) <> 2
     or (select count(*) from public.blocks where blocker_id = v_gd) <> 1
     or not exists (select 1 from public.profiles where id = v_gd) then
    raise exception 'FAIL: setup — the account to delete is missing some rows';
  end if;
end $$;

-- anon can't call it; a signed-in role without a user id is refused.
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select pg_temp.expect_error('select public.delete_my_account()', '42501', 'anon calls delete_my_account');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated"}';
select pg_temp.expect_error('select public.delete_my_account()', 'NOT_AUTHENTICATED', 'delete_my_account without a user id');
reset role;

select pg_temp.act_as(pg_temp.u('gd'));
select public.delete_my_account();
reset role;

do $$
declare
  v_gd uuid := pg_temp.u('gd');
  v_bd uuid := pg_temp.u('bd');
begin
  if exists (select 1 from auth.users where id = v_gd) then
    raise exception 'FAIL: delete_my_account left the auth.users row';
  end if;
  if exists (select 1 from public.profiles where id = v_gd) then
    raise exception 'FAIL: profile not deleted';
  end if;
  if exists (select 1 from public.friendships where v_gd in (girl_id, boy_id)) then
    raise exception 'FAIL: friendships not deleted';
  end if;
  if exists (select 1 from public.messages where friendship_id = pg_temp.v('f_del') or sender_id = v_gd or visible_to = v_gd) then
    raise exception 'FAIL: messages of the deleted user''s chats not deleted';
  end if;
  if exists (select 1 from public.coin_ledger where user_id = v_gd) then
    raise exception 'FAIL: coin_ledger rows not deleted';
  end if;
  if exists (select 1 from public.profile_tags where v_gd in (giver_id, receiver_id)) then
    raise exception 'FAIL: profile_tags not deleted';
  end if;
  if exists (select 1 from public.reports where v_gd in (reporter_id, reported_id)) then
    raise exception 'FAIL: reports by / about the deleted user not deleted';
  end if;
  if exists (select 1 from public.blocks where v_gd in (blocker_id, blocked_id))
     or exists (select 1 from public.verification_submissions where user_id = v_gd)
     or exists (select 1 from public.profile_media where user_id = v_gd) then
    raise exception 'FAIL: blocks / verification / profile_media not deleted';
  end if;

  -- The partner's other data is untouched.
  if not exists (select 1 from auth.users where id = v_bd) or not exists (select 1 from public.profiles where id = v_bd) then
    raise exception 'FAIL: partner account deleted';
  end if;
  if (select invited_by from public.profiles where id = v_bd) is not null then
    raise exception 'FAIL: invited_by not cleared when the inviter was deleted';
  end if;
  if (select status from public.friendships where id = pg_temp.v('f_keep')) is distinct from 'active' then
    raise exception 'FAIL: partner''s other friendship touched';
  end if;
  if (select count(*) from public.messages where friendship_id = pg_temp.v('f_keep')) <> 2 then
    raise exception 'FAIL: partner''s other messages touched';
  end if;
  if public.coin_balance(v_bd) <> 30 then
    raise exception 'FAIL: partner''s coins touched';
  end if;
  if not exists (select 1 from public.profile_tags where giver_id = pg_temp.u('gx') and receiver_id = v_bd) then
    raise exception 'FAIL: partner''s tag from another girl deleted';
  end if;
  if not exists (select 1 from public.reports where reporter_id = pg_temp.u('gx') and reported_id = v_bd) then
    raise exception 'FAIL: another user''s report about the partner deleted';
  end if;
  if (select count(*) from public.profile_media where user_id = v_bd) <> 3 then
    raise exception 'FAIL: partner''s media rows touched';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Storage: owners delete their own folder in all six buckets, never another user's.
--    Verification, voice replies and chat voice only inside the one-hour deletion window.
-- ---------------------------------------------------------------------------
do $$
declare
  v_qual text := (select qual from pg_policies
                   where schemaname = 'storage' and tablename = 'objects' and policyname = 'choosy_media_delete_own'
                     and cmd = 'DELETE' and roles = array['authenticated']::name[]);
  b text;
begin
  if v_qual is null then raise exception 'FAIL: choosy_media_delete_own missing or not DELETE to authenticated'; end if;
  foreach b in array array['verification', 'profile-media', 'voice-intros', 'profile-blur', 'voice-replies', 'chat-voice'] loop
    if position(quote_literal(b) in v_qual) = 0 then
      raise exception 'FAIL: choosy_media_delete_own does not cover bucket %', b;
    end if;
  end loop;
  if position('foldername' in v_qual) = 0 or position('auth.uid()' in v_qual) = 0 then
    raise exception 'FAIL: choosy_media_delete_own is not limited to the owner''s folder';
  end if;
  if position('deletion_window_open' in v_qual) = 0 then
    raise exception 'FAIL: choosy_media_delete_own does not gate evidence buckets on the deletion window';
  end if;
end $$;

select pg_temp.fake_upload(b, pg_temp.u(o) || case when b = 'chat-voice' then '/' || gen_random_uuid() else '' end
                              || '/cmp-del-' || b || '.bin')
  from unnest(array['verification', 'profile-media', 'voice-intros', 'profile-blur', 'voice-replies', 'chat-voice']) b,
       unnest(array['gs', 'gx']) o;

-- Direct deletes are refused by Supabase's storage.protect_delete trigger unless the
-- Storage API's flag is set; set it as the API does so the RLS policy is what's tested.
select set_config('storage.allow_delete_query', 'true', true);

select pg_temp.act_as(pg_temp.u('gs'));
do $$
declare
  n integer;
begin
  delete from storage.objects where name like pg_temp.u('gx')::text || '/%';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: user deleted % objects in another user''s folder', n; end if;

  -- Evidence buckets are locked outside the account deletion window.
  delete from storage.objects
   where name like pg_temp.u('gs') || '/%cmp-del-%' and bucket_id in ('verification', 'voice-replies', 'chat-voice');
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: owner deleted % evidence files without starting account deletion', n; end if;

  -- Replaceable media stays deletable any time.
  delete from storage.objects where bucket_id = 'profile-media' and name = pg_temp.u('gs') || '/cmp-del-profile-media.bin';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: owner could not delete her own photo'; end if;
end $$;

-- Refused until account deletion starts, then allowed.
reset role;
select pg_temp.act_as(pg_temp.u('gs'));
do $$
declare
  n integer;
begin
  delete from storage.objects where bucket_id = 'verification' and name = pg_temp.u('gs') || '/cmp-del-verification.bin';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: owner deleted verification before starting account deletion'; end if;

  perform public.begin_account_deletion();

  delete from storage.objects where bucket_id = 'verification' and name = pg_temp.u('gs') || '/cmp-del-verification.bin';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: owner could not delete her verification file'; end if;

  delete from storage.objects where bucket_id = 'chat-voice' and name like pg_temp.u('gs') || '/%/cmp-del-chat-voice.bin';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: owner could not delete her chat voice note'; end if;

  delete from storage.objects where name like pg_temp.u('gs') || '/%cmp-del-%';
  get diagnostics n = row_count;
  if n <> 3 then raise exception 'FAIL: owner deleted % of her 3 remaining files', n; end if;

  delete from storage.objects where name like pg_temp.u('gx')::text || '/%';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: deletion window let the user delete % of another user''s objects', n; end if;
end $$;
reset role;
-- gs is now closing her account; clear her claims so later setup isn't run "as" her.
select set_config('request.jwt.claims', '', true);
select set_config('storage.allow_delete_query', 'false', true);

do $$
begin
  if exists (select 1 from storage.objects where name like pg_temp.u('gs') || '/%cmp-del-%') then
    raise exception 'FAIL: owner''s files still there';
  end if;
  if (select count(*) from storage.objects where name like pg_temp.u('gx') || '/%cmp-del-%') <> 6 then
    raise exception 'FAIL: another user''s files were deleted';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. my_review_details: status and reason of the selfie and the latest voice / video intro
-- ---------------------------------------------------------------------------
select pg_temp.fake_upload('verification', pg_temp.u('br') || '/selfie.jpg');
insert into public.verification_submissions (user_id, selfie_path) values (pg_temp.u('br'), pg_temp.u('br') || '/selfie.jpg');
update public.profiles set verification_status = 'pending' where id = pg_temp.u('br');
select pg_temp.fake_upload('voice-intros', pg_temp.u('br') || '/old.m4a');
select pg_temp.fake_upload('voice-intros', pg_temp.u('br') || '/new.m4a');
insert into public.voice_intros (user_id, question, storage_path, duration_ms, status, created_at)
values (pg_temp.u('br'), 'What do your friends remember you for?', pg_temp.u('br') || '/old.m4a', 9000, 'approved', now() - interval '1 day'),
       (pg_temp.u('br'), 'What is your perfect Sunday?', pg_temp.u('br') || '/new.m4a', 9000, 'pending', now());
select pg_temp.fake_upload('profile-media', pg_temp.u('br') || '/old.mp4');
select pg_temp.fake_upload('profile-media', pg_temp.u('br') || '/new.mp4');
insert into public.video_intros (user_id, storage_path, duration_ms, status, created_at)
values (pg_temp.u('br'), pg_temp.u('br') || '/old.mp4', 9000, 'approved', now() - interval '1 day'),
       (pg_temp.u('br'), pg_temp.u('br') || '/new.mp4', 9000, 'pending', now());

select pg_temp.act_as(pg_temp.u('br'));
do $$
declare
  d jsonb := public.my_review_details();
begin
  if d->'selfie' is distinct from '{"status": "pending", "reason": null}'::jsonb
     or d->'voice' is distinct from '{"status": "pending", "reason": null}'::jsonb
     or d->'video' is distinct from '{"status": "pending", "reason": null}'::jsonb then
    raise exception 'FAIL: my_review_details before review: %', d;
  end if;
end $$;
reset role;
select public.apply_review(pg_temp.u('br'), false, false, 'Blurry');

select pg_temp.act_as(pg_temp.u('br'));
do $$
declare
  d jsonb := public.my_review_details();
begin
  if d->'selfie' is distinct from '{"status": "rejected", "reason": "Blurry"}'::jsonb then
    raise exception 'FAIL: selfie review details wrong: %', d->'selfie';
  end if;
  if d->'voice' is distinct from '{"status": "rejected", "reason": "Blurry"}'::jsonb then
    raise exception 'FAIL: latest voice intro review details wrong: %', d->'voice';
  end if;
  if d->'video' is distinct from '{"status": "rejected", "reason": "Blurry"}'::jsonb then
    raise exception 'FAIL: latest video intro review details wrong: %', d->'video';
  end if;
  if (select status from public.voice_intros where storage_path = pg_temp.u('br') || '/old.m4a') is distinct from 'approved' then
    raise exception 'FAIL: rejecting touched the older voice intro';
  end if;
  if (select verification_status from public.profiles where id = pg_temp.u('br')) is distinct from 'rejected' then
    raise exception 'FAIL: rejection did not reach the profile';
  end if;
end $$;

-- Nothing submitted yet: all three are null.
select pg_temp.act_as(pg_temp.u('gl'));
do $$
declare
  d jsonb := public.my_review_details();
begin
  if d is distinct from '{"selfie": null, "voice": null, "video": null}'::jsonb then
    raise exception 'FAIL: my_review_details for a user with nothing submitted: %', d;
  end if;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- 4. Invites
-- ---------------------------------------------------------------------------
select pg_temp.fake_upload('verification', pg_temp.u(n) || '/selfie.jpg') from unnest(array['gn', 'gm', 'gp']) n;
insert into public.verification_submissions (user_id, selfie_path)
select pg_temp.u(n), pg_temp.u(n) || '/selfie.jpg' from unnest(array['gn', 'gm', 'gp']) n;

select pg_temp.act_as(pg_temp.u('gi'));
do $$
declare
  v1 jsonb := public.my_invite();
  v2 jsonb := public.my_invite();
begin
  if coalesce(v1->>'code', '') !~ '^[A-HJ-NP-Z2-9]{6}$' then
    raise exception 'FAIL: invite code is not 6 characters from the alphabet: %', v1->>'code';
  end if;
  if v2->>'code' is distinct from v1->>'code' then
    raise exception 'FAIL: second my_invite call changed the code';
  end if;
  if (select invite_code from public.profiles where id = pg_temp.u('gi')) is distinct from v1->>'code' then
    raise exception 'FAIL: invite code not stored on the profile';
  end if;
  if (v1->'can_redeem') is distinct from 'false'::jsonb or (v1->'friends_verified') is distinct from '0'::jsonb
     or (v1->'invited_by') is distinct from 'null'::jsonb then
    raise exception 'FAIL: my_invite for a verified, uninvited girl: %', v1;
  end if;
  perform pg_temp.keep_text('code_gi', v1->>'code');
end $$;

select pg_temp.act_as(pg_temp.u('gn'));
do $$
declare
  v jsonb := public.my_invite();
begin
  if (v->'can_redeem') is distinct from 'true'::jsonb then raise exception 'FAIL: pending, uninvited girl cannot redeem'; end if;
  perform pg_temp.keep_text('code_gn', v->>'code');
end $$;
select pg_temp.expect_error('select public.redeem_invite(pg_temp.vt(''code_gn''))', 'INVALID_INVITE', 'redeem own code');
select pg_temp.expect_error('select public.redeem_invite(''O0O0O0'')', 'INVALID_INVITE', 'redeem a code that cannot exist');
select pg_temp.expect_error('select public.redeem_invite(null)', 'INVALID_INVITE', 'redeem a null code');
do $$
declare
  v jsonb := public.redeem_invite('  ' || lower(pg_temp.vt('code_gi')) || ' ');
begin
  if v->>'invited_by' is distinct from 'Isha' or (v->'can_redeem') is distinct from 'false'::jsonb
     or v->>'code' is distinct from pg_temp.vt('code_gn') then
    raise exception 'FAIL: redeem_invite result: %', v;
  end if;
  if (select invited_by from public.profiles where id = pg_temp.u('gn')) is distinct from pg_temp.u('gi') then
    raise exception 'FAIL: redeem_invite did not set invited_by';
  end if;
end $$;
select pg_temp.expect_error('select public.redeem_invite(pg_temp.vt(''code_gi''))', 'ALREADY_INVITED', 'redeem twice');
select pg_temp.expect_error('select public.redeem_invite(''O0O0O0'')', 'ALREADY_INVITED', 'redeem a bad code after being invited');

select pg_temp.act_as(pg_temp.u('ga'));
select pg_temp.expect_error('select public.redeem_invite(pg_temp.vt(''code_gi''))', 'TOO_LATE_FOR_INVITE', 'redeem after verification approved');
reset role;

do $$
begin
  if exists (select 1 from public.coin_ledger where reason = 'invite' and user_id in (pg_temp.u('gi'), pg_temp.u('gn'))) then
    raise exception 'FAIL: invite coins before the invitee is verified';
  end if;
end $$;

-- Approve the invitee twice: welcome and invite coins once each.
select public.apply_review(pg_temp.u('gn'), true, false, null);
select public.apply_review(pg_temp.u('gn'), true, false, null);
do $$
begin
  if (select count(*) from public.coin_ledger where user_id = pg_temp.u('gn') and reason = 'invite') <> 1
     or not exists (select 1 from public.coin_ledger where user_id = pg_temp.u('gn') and reason = 'invite'
                     and delta = 50 and ref_id = pg_temp.u('gi')) then
    raise exception 'FAIL: invitee did not get exactly one +50 invite row';
  end if;
  if (select count(*) from public.coin_ledger where user_id = pg_temp.u('gi') and reason = 'invite') <> 1
     or not exists (select 1 from public.coin_ledger where user_id = pg_temp.u('gi') and reason = 'invite'
                     and delta = 50 and ref_id = pg_temp.u('gn')) then
    raise exception 'FAIL: inviter did not get exactly one +50 invite row';
  end if;
  if (select count(*) from public.coin_ledger where user_id = pg_temp.u('gn') and reason = 'welcome') <> 1
     or (select sum(delta) from public.coin_ledger where user_id = pg_temp.u('gn') and reason = 'welcome') <> 30 then
    raise exception 'FAIL: invitee did not get the 30 welcome coins once';
  end if;
  if public.coin_balance(pg_temp.u('gn')) <> 80 or public.coin_balance(pg_temp.u('gi')) <> 50 then
    raise exception 'FAIL: balances after invite: invitee %, inviter %',
      public.coin_balance(pg_temp.u('gn')), public.coin_balance(pg_temp.u('gi'));
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('gi'));
do $$
begin
  if (public.my_invite()->'friends_verified') is distinct from '1'::jsonb then
    raise exception 'FAIL: my_invite friends_verified should be 1';
  end if;
end $$;

-- A banned inviter: nobody gets invite coins, and her code no longer works.
select pg_temp.act_as(pg_temp.u('gb'));
select pg_temp.keep_text('code_gb', public.my_invite()->>'code');
select pg_temp.act_as(pg_temp.u('gm'));
select public.redeem_invite(pg_temp.vt('code_gb'));
reset role;
update public.profiles set is_banned = true where id = pg_temp.u('gb');

select pg_temp.act_as(pg_temp.u('gp'));
select pg_temp.expect_error('select public.redeem_invite(pg_temp.vt(''code_gb''))', 'INVALID_INVITE', 'redeem a banned user''s code');
reset role;

select public.apply_review(pg_temp.u('gm'), true, false, null);
do $$
begin
  if exists (select 1 from public.coin_ledger where user_id = pg_temp.u('gb')) then
    raise exception 'FAIL: banned inviter got coins';
  end if;
  if exists (select 1 from public.coin_ledger where user_id = pg_temp.u('gm') and reason = 'invite') then
    raise exception 'FAIL: invitee of a banned inviter got invite coins';
  end if;
  if (select coalesce(sum(delta), 0) from public.coin_ledger where user_id = pg_temp.u('gm') and reason = 'welcome') <> 30 then
    raise exception 'FAIL: invitee of a banned inviter missed the welcome coins';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Unread counts
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('gu'));
select pg_temp.keep('req_u', (public.send_friend_request(pg_temp.u('bu'))->>'id')::uuid);
select pg_temp.act_as(pg_temp.u('bu'));
select pg_temp.keep('f_u', (public.respond_friend_request(pg_temp.v('req_u'), true)->>'friendship_id')::uuid);
do $$
begin
  if public.my_unread_count() <> 0 then raise exception 'FAIL: new chat starts with unread messages'; end if;
end $$;

-- Every statement in this transaction shares now(): move the read markers back so new messages are newer.
reset role;
update public.friendships
   set girl_last_read_at = now() - interval '1 hour', boy_last_read_at = now() - interval '1 hour'
 where id = pg_temp.v('f_u');

select pg_temp.act_as(pg_temp.u('bu'));
do $$
begin
  if public.my_unread_count() <> 0 then
    raise exception 'FAIL: the "started the chat" system message counts as unread';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('gu'));
select public.send_message(pg_temp.v('f_u'), 'Hi Uday');
select public.send_message(pg_temp.v('f_u'), 'How was the trek?');
do $$
begin
  if public.my_unread_count() <> 0 then raise exception 'FAIL: her own messages count as unread for her'; end if;
end $$;

select pg_temp.act_as(pg_temp.u('bu'));
do $$
begin
  if public.my_unread_count() <> 2 then
    raise exception 'FAIL: boy unread count % after 2 messages', public.my_unread_count();
  end if;
  if (select (c->>'unread')::int from jsonb_array_elements(public.my_chats()->'chats') c
       where c->>'friendship_id' = pg_temp.v('f_u')::text) is distinct from 2 then
    raise exception 'FAIL: my_chats unread should be 2';
  end if;
end $$;
select public.send_message(pg_temp.v('f_u'), 'Hey Uma!');
do $$
begin
  if public.my_unread_count() <> 2 then raise exception 'FAIL: his own message counts as unread for him'; end if;
end $$;
select public.mark_chat_read(pg_temp.v('f_u'));
do $$
begin
  if public.my_unread_count() <> 0 then raise exception 'FAIL: unread not 0 after mark_chat_read'; end if;
  if (select (c->>'unread')::int from jsonb_array_elements(public.my_chats()->'chats') c
       where c->>'friendship_id' = pg_temp.v('f_u')::text) is distinct from 0 then
    raise exception 'FAIL: my_chats unread not 0 after mark_chat_read';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('gu'));
do $$
begin
  if public.my_unread_count() <> 1 then
    raise exception 'FAIL: girl unread should be 1 (his one message); got %', public.my_unread_count();
  end if;
end $$;

-- Someone else can't mark the pair's chat read.
select pg_temp.act_as(pg_temp.u('gi'));
select public.mark_chat_read(pg_temp.v('f_u'));
reset role;
do $$
begin
  if (select girl_last_read_at from public.friendships where id = pg_temp.v('f_u')) >= now() then
    raise exception 'FAIL: a third user moved the girl''s read marker';
  end if;
end $$;

-- A system notice meant for her counts for her only.
insert into public.messages (friendship_id, sender_id, kind, body, visible_to)
values (pg_temp.v('f_u'), null, 'system', 'Uday viewed your photo', pg_temp.u('gu'));

select pg_temp.act_as(pg_temp.u('gu'));
do $$
begin
  if public.my_unread_count() <> 2 then
    raise exception 'FAIL: system notice for her not counted (got %)', public.my_unread_count();
  end if;
  if (select (c->>'unread')::int from jsonb_array_elements(public.my_chats()->'chats') c
       where c->>'friendship_id' = pg_temp.v('f_u')::text) is distinct from 2 then
    raise exception 'FAIL: my_chats unread for her should be 2';
  end if;
end $$;
select public.mark_chat_read(pg_temp.v('f_u'));
do $$
begin
  if public.my_unread_count() <> 0 then raise exception 'FAIL: her unread not 0 after mark_chat_read'; end if;
end $$;
select pg_temp.expect_error('select public.unread_in(pg_temp.v(''f_u''), pg_temp.u(''bu''))', '42501', 'user calls unread_in');
select pg_temp.expect_error('update public.friendships set boy_last_read_at = now()', '42501', 'user writes a read marker directly');

select pg_temp.act_as(pg_temp.u('bu'));
do $$
begin
  if public.my_unread_count() <> 0 then raise exception 'FAIL: her system notice counts for him'; end if;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- 6. Rate limits
-- ---------------------------------------------------------------------------
with f as (insert into public.friendships (girl_id, boy_id) values (pg_temp.u('gr'), pg_temp.u('brl')) returning id)
select pg_temp.keep('f_rl', (select id from f));

select pg_temp.act_as(pg_temp.u('gr'));
do $$
begin
  for i in 1..20 loop
    perform public.send_message(pg_temp.v('f_rl'), 'Message number ' || i);
  end loop;
end $$;
select pg_temp.expect_error('select public.send_message(pg_temp.v(''f_rl''), ''one more'')', 'SLOW_DOWN', '21st message in a minute');
do $$
begin
  if (select count(*) from public.messages where sender_id = pg_temp.u('gr')) <> 20 then
    raise exception 'FAIL: the refused message was stored';
  end if;
end $$;

-- The limit is per sender.
select pg_temp.act_as(pg_temp.u('brl'));
select public.send_message(pg_temp.v('f_rl'), 'Slow down, Rita!');

-- Reports: 9 earlier today, the 10th goes through, the 11th is refused.
reset role;
insert into public.reports (reporter_id, reported_id, reason)
select pg_temp.u('gr'), pg_temp.u('brl'), 'other'::public.report_reason from generate_series(1, 9);
select pg_temp.act_as(pg_temp.u('gr'));
select public.report_user(pg_temp.v('f_rl'), 'other', 'Tenth report', false);
select pg_temp.expect_error('select public.report_user(pg_temp.v(''f_rl''), ''other'', ''Eleventh'', false)', 'SLOW_DOWN', '11th report in a day');
do $$
begin
  if (select count(*) from public.reports where reporter_id = pg_temp.u('gr')) <> 10 then
    raise exception 'FAIL: report count after the refused 11th report';
  end if;
end $$;

-- Reports older than a day don't count.
reset role;
insert into public.reports (reporter_id, reported_id, reason, created_at)
select pg_temp.u('brl'), pg_temp.u('gr'), 'other'::public.report_reason, now() - interval '2 days' from generate_series(1, 10);
select pg_temp.act_as(pg_temp.u('brl'));
select public.report_user(pg_temp.v('f_rl'), 'abuse', null, false);
reset role;

-- ---------------------------------------------------------------------------
-- 7. Languages
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('gl'));
do $$
declare
  p public.profiles := public.save_profile('Lata', '2000-01-01', 'Sector 18', 'Noida', array['gym', 'chatting'], true,
                                           array['hindi', 'punjabi']);
begin
  if p.languages is distinct from array['hindi', 'punjabi'] or p.onboarding_step is distinct from 'done' then
    raise exception 'FAIL: save_profile did not save languages / finish onboarding: % %', p.languages, p.onboarding_step;
  end if;
end $$;
select pg_temp.expect_error(
  'select public.save_profile(''Lata'', ''2000-01-01'', ''Sector 18'', ''Noida'', array[''gym''], true, array[''hindi'', ''tamil''])',
  '23514', 'invalid language');
do $$
begin
  if (select languages from public.profiles where id = pg_temp.u('gl')) is distinct from array['hindi', 'punjabi'] then
    raise exception 'FAIL: refused save changed languages';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('bl1'));
select public.save_profile('Lakshay', '1998-03-03', 'Sector 50', 'Noida', array['gym', 'trek'], p_languages => array['punjabi', 'hindi']);
select pg_temp.act_as(pg_temp.u('bl2'));
select public.save_profile('Manish', '1998-04-04', 'Sector 76', 'Noida', array['study'], true, array['english']);

select pg_temp.act_as(pg_temp.u('gl'));
do $$
declare
  v_pa jsonb := public.discover_feed(p_city => 'Noida', p_limit => 50, p_languages => array['punjabi']);
  v_any jsonb := public.discover_feed(p_limit => 50, p_languages => array['punjabi']);
  v_two jsonb := public.discover_feed(p_city => 'Noida', p_limit => 50, p_languages => array['english', 'punjabi']);
  v_all jsonb := public.discover_feed(p_city => 'Noida', p_limit => 50);
  v_empty jsonb := public.discover_feed(p_city => 'Noida', p_limit => 50, p_languages => '{}'::text[]);
begin
  if jsonb_array_length(v_pa) <> 1 or v_pa->0->>'id' is distinct from pg_temp.u('bl1')::text then
    raise exception 'FAIL: punjabi filter in Noida should return only Lakshay: %', v_pa;
  end if;
  if exists (select 1 from jsonb_array_elements(v_any) e where not (e->'languages') ? 'punjabi') then
    raise exception 'FAIL: punjabi filter returned a boy without punjabi';
  end if;
  if not v_any @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('bl1'))) then
    raise exception 'FAIL: punjabi filter without a city misses Lakshay';
  end if;
  if (select array_agg(e->>'id' order by e->>'id') from jsonb_array_elements(v_two) e)
     is distinct from array[pg_temp.u('bl1')::text, pg_temp.u('bl2')::text] then
    raise exception 'FAIL: english/punjabi filter should return Lakshay and Manish: %', v_two;
  end if;
  if not v_all @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('bl1')),
                                    jsonb_build_object('id', pg_temp.u('bl2')),
                                    jsonb_build_object('id', pg_temp.u('bl3'))) then
    raise exception 'FAIL: feed without a language filter misses a live boy';
  end if;
  if v_empty is distinct from v_all then
    raise exception 'FAIL: an empty language list should not filter';
  end if;
  if v_pa->0->'languages' is distinct from '["punjabi", "hindi"]'::jsonb then
    raise exception 'FAIL: feed card lacks languages';
  end if;
end $$;

-- Without a language filter the feed is exactly the live boys of the city with an open slot.
reset role;
do $$
declare
  v_feed jsonb;
  v_expected text[];
  v_got text[];
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u('gl'), 'role', 'authenticated')::text, true);
  v_feed := public.discover_feed(p_city => 'Noida', p_limit => 50);
  select array_agg(id::text order by id::text) into v_expected from public.profiles
   where city = 'Noida' and role = 'boy' and public.boy_is_live(id) and public.boy_open_slots_used(id) < 3;
  select array_agg(e->>'id' order by e->>'id') into v_got from jsonb_array_elements(v_feed) e;
  if v_got is distinct from v_expected then
    raise exception 'FAIL: feed without a language filter is not all live boys: % vs %', v_got, v_expected;
  end if;
  if public.boy_card(pg_temp.u('bl1'))->'languages' is distinct from '["punjabi", "hindi"]'::jsonb
     or public.boy_card(pg_temp.u('bl3'))->'languages' is distinct from '[]'::jsonb then
    raise exception 'FAIL: boy_card languages wrong';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Plus: up to 3 intros on different questions (latest each); otherwise only the latest
-- ---------------------------------------------------------------------------
select pg_temp.fake_upload('voice-intros', pg_temp.u('bp') || '/' || f || '.m4a')
  from unnest(array['q1-old', 'q1', 'q2', 'q3', 'q4-pending']) f;
insert into public.voice_intros (user_id, question, storage_path, duration_ms, status, created_at)
values (pg_temp.u('bp'), 'What do your friends remember you for?', pg_temp.u('bp') || '/q1-old.m4a', 8000, 'approved', now() - interval '4 days'),
       (pg_temp.u('bp'), 'What do your friends remember you for?', pg_temp.u('bp') || '/q1.m4a', 9000, 'approved', now() - interval '3 days'),
       (pg_temp.u('bp'), 'What is your perfect Sunday?', pg_temp.u('bp') || '/q2.m4a', 10000, 'approved', now() - interval '2 days'),
       (pg_temp.u('bp'), 'Which trek should everyone do once?', pg_temp.u('bp') || '/q3.m4a', 11000, 'approved', now() - interval '1 day'),
       (pg_temp.u('bp'), 'What makes you laugh?', pg_temp.u('bp') || '/q4-pending.m4a', 12000, 'pending', now());

do $$
declare
  c jsonb := public.boy_card(pg_temp.u('bp'));
begin
  if jsonb_array_length(c->'voices') is distinct from 1 or c->'voices'->0->>'path' is distinct from pg_temp.u('bp') || '/q3.m4a' then
    raise exception 'FAIL: without Plus voices should be only the latest approved intro: %', c->'voices';
  end if;
  if c->'voice'->>'path' is distinct from pg_temp.u('bp') || '/q3.m4a' then
    raise exception 'FAIL: voice should be the latest approved intro';
  end if;
end $$;

-- An expired Plus doesn't count.
insert into public.subscriptions (user_id, plan, starts_at, expires_at)
values (pg_temp.u('bp'), 'plus', now() - interval '40 days', now() - interval '10 days');
do $$
begin
  if jsonb_array_length(public.boy_card(pg_temp.u('bp'))->'voices') is distinct from 1 then
    raise exception 'FAIL: expired Plus still shows several voices';
  end if;
end $$;

insert into public.subscriptions (user_id, plan, starts_at, expires_at)
values (pg_temp.u('bp'), 'plus', now(), now() + interval '30 days');
do $$
declare
  c jsonb := public.boy_card(pg_temp.u('bp'));
begin
  if (select array_agg(e->>'path' order by i) from jsonb_array_elements(c->'voices') with ordinality x(e, i))
     is distinct from array[pg_temp.u('bp') || '/q3.m4a', pg_temp.u('bp') || '/q2.m4a', pg_temp.u('bp') || '/q1.m4a'] then
    raise exception 'FAIL: with Plus voices should be q3, q2, q1 (latest per question): %', c->'voices';
  end if;
  if (select count(distinct e->>'question') from jsonb_array_elements(c->'voices') e) <> 3 then
    raise exception 'FAIL: Plus voices repeat a question';
  end if;
  if c->'voices'->2->>'duration_ms' is distinct from '9000' then
    raise exception 'FAIL: Plus voices picked the older intro for the repeated question';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 9. The old call style save_profile(name, dob, area, city, tags[] [, allow_paid_unlock]) still works
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('bo'));
do $$
declare
  p public.profiles := public.save_profile('Om', '1999-01-01', 'Sector 62', 'Noida', array['gym', 'trek']);
begin
  if p.onboarding_step is distinct from 'voice' or p.allow_paid_unlock is distinct from true
     or p.languages is distinct from '{}'::text[] or p.good_for is distinct from array['gym', 'trek'] then
    raise exception 'FAIL: 5-argument save_profile: step %, allow %, languages %, good_for %',
      p.onboarding_step, p.allow_paid_unlock, p.languages, p.good_for;
  end if;
  p := public.save_profile('Om', '1999-01-01', 'Sector 62', 'Noida', array['gym'], false);
  if p.allow_paid_unlock is distinct from false or p.onboarding_step is distinct from 'voice'
     or p.languages is distinct from '{}'::text[] then
    raise exception 'FAIL: 6-argument save_profile';
  end if;
  p := public.save_profile('Om', '1999-01-01', 'Sector 62', 'Noida', array['gym'], false, array['english']);
  p := public.save_profile('Om', '1999-01-01', 'Sector 62', 'Noida', array['gym']);
  if p.languages is distinct from array['english'] then
    raise exception 'FAIL: save_profile without languages cleared them';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 10. New columns are not directly writable; anon and function privileges
-- ---------------------------------------------------------------------------
select pg_temp.expect_error('update public.profiles set languages = array[''hindi'']', '42501', 'user writes languages directly');
select pg_temp.expect_error('update public.profiles set invite_code = ''AAAAAA''', '42501', 'user writes invite_code directly');
select pg_temp.expect_error('update public.profiles set invited_by = pg_temp.u(''gi'')', '42501', 'user writes invited_by directly');
select pg_temp.expect_error(
  'insert into public.coin_ledger (user_id, delta, reason) values (pg_temp.u(''bo''), 50, ''invite'')',
  '42501', 'user mints invite coins');
reset role;

do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')) then
    raise exception 'FAIL: anon can execute a public function';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public'
                and p.proname in ('unread_in', 'apply_review', 'grant_coins', 'boy_card', 'has_plan', 'coin_balance')
                and has_function_privilege('authenticated', p.oid, 'execute')) then
    raise exception 'FAIL: an internal helper is executable by authenticated';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public'
                and p.proname in ('delete_my_account', 'my_review_details', 'my_invite', 'redeem_invite',
                                  'mark_chat_read', 'my_unread_count', 'save_profile', 'discover_feed')
                and not has_function_privilege('authenticated', p.oid, 'execute')) then
    raise exception 'FAIL: a new RPC is not executable by authenticated';
  end if;
end $$;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select pg_temp.expect_error('select public.my_review_details()', '42501', 'anon calls my_review_details');
select pg_temp.expect_error('select public.my_invite()', '42501', 'anon calls my_invite');
select pg_temp.expect_error('select public.redeem_invite(''ABCDEF'')', '42501', 'anon calls redeem_invite');
select pg_temp.expect_error('select public.my_unread_count()', '42501', 'anon calls my_unread_count');
select pg_temp.expect_error('select public.mark_chat_read(gen_random_uuid())', '42501', 'anon calls mark_chat_read');
select pg_temp.expect_error('select public.discover_feed()', '42501', 'anon calls discover_feed');
select pg_temp.expect_error(
  'select public.save_profile(''X'', ''2000-01-01'', ''Sector 1'', ''Noida'', array[''gym''])', '42501', 'anon calls save_profile');
reset role;

do $$ begin raise notice 'ALL COMPLETION CHECKS PASSED'; end $$;
select 'ALL COMPLETION CHECKS PASSED' as result;

rollback;
