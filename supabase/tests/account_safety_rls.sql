-- RLS / RPC checks for the account safety follow-ups (migration *_account_safety).
-- Run the whole file against the linked database. Everything is rolled back.
-- Any failed check raises an exception; success ends with
-- 'ALL ACCOUNT SAFETY CHECKS PASSED'.
--
-- Test users (all acct-test-*@example.com) live in Noida, which no real user may use
-- (checked below).
--   Ban evasion: xb (banned, deletes) -> xb2 returns; xc (clean, deletes) -> xc2 returns;
--                xr (reported, deletes) -> xr2 returns, onboards, is approved;
--                xq (reported, deletes) -> xq2 returns, reported again, banned, deletes -> xq3 returns;
--                rp files the reports; adm is an admin
--   Unread:      gu with bu1 (active chat), bu2 (frozen chat), bu3 (ended chat)
--   Invites:     ii (inviter, verified late) with in1, in2, in3; ibn (banned inviter) with inb
--   Deletion window: dw

begin;

-- Helper: test user name -> fixed id.
create function pg_temp.u(p_name text) returns uuid language plpgsql immutable as $$
declare
  v_suffix text := case p_name
    when 'xb' then '01' when 'xb2' then '02' when 'xr' then '03' when 'xr2' then '04'
    when 'xq' then '05' when 'xq2' then '06' when 'xq3' then '07' when 'xc' then '08'
    when 'xc2' then '09' when 'rp' then '0a' when 'adm' then '0b' when 'gu' then '0c'
    when 'bu1' then '0d' when 'bu2' then '0e' when 'bu3' then '0f' when 'ii' then '10'
    when 'in1' then '11' when 'in2' then '12' when 'in3' then '13' when 'ibn' then '14'
    when 'inb' then '15' when 'dw' then '16' end;
begin
  if v_suffix is null then raise exception 'unknown test user %', p_name; end if;
  return ('00000000-0000-4000-e000-0000000000' || v_suffix)::uuid;
end $$;

-- Helper: a new auth user (the profile comes from handle_new_user).
create function pg_temp.new_user(p_name text, p_email text) returns void language plpgsql as $$
begin
  insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (pg_temp.u(p_name), '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
          p_email, '{}'::jsonb, '{}'::jsonb, now(), now());
end $$;

-- Helper: expected hash, computed here from an already normalised email (independent of email_hash).
create function pg_temp.h(p_normalised_email text) returns text language sql immutable as $$
  select encode(sha256(convert_to(p_normalised_email, 'UTF8')), 'hex');
$$;

select pg_temp.new_user(n, 'acct-test-' || n || '@example.com')
  from unnest(array['xb', 'xr', 'xq', 'xc', 'rp', 'adm', 'gu', 'bu1', 'bu2', 'bu3',
                    'ii', 'in1', 'in2', 'in3', 'ibn', 'inb', 'dw']) n;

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
  perform set_config('acct.' || p_key, p_val::text, true);
end $$;

create function pg_temp.v(p_key text) returns uuid language sql stable as $$
  select current_setting('acct.' || p_key)::uuid;
$$;

create function pg_temp.keep_text(p_key text, p_val text) returns void language plpgsql as $$
begin
  if p_val is null then raise exception 'FAIL: nothing to remember for %', p_key; end if;
  perform set_config('acct.' || p_key, p_val, true);
end $$;

create function pg_temp.vt(p_key text) returns text language sql stable as $$
  select current_setting('acct.' || p_key);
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
              where p.city = 'Noida' and u.email not like 'acct-test-%') then
    raise exception 'FAIL: a real user lives in Noida; pick another test city';
  end if;
  if exists (select 1 from public.profiles where id = pg_temp.u('xb') and (is_banned or hidden_for_review)) then
    raise exception 'FAIL: setup — a fresh test user starts banned / hidden';
  end if;
end $$;

-- p_submitted: a pending verification submission exists (shows in admin_queue once onboarding is done).
create function pg_temp.setup_girl(p_user text, p_name text, p_verified boolean, p_submitted boolean default false)
returns void language plpgsql as $$
declare
  v_uid uuid := pg_temp.u(p_user);
begin
  update public.profiles
     set role = 'girl', first_name = p_name, birth_date = '2000-02-02', city = 'Noida', area = 'Sector 18',
         looking_for = array['gym', 'chatting'],
         verification_status = (case when p_verified then 'approved' when p_submitted then 'pending'
                                     else 'not_started' end)::public.verification_status,
         waitlist_status = 'not_applicable', onboarding_step = 'done', onboarded_at = now()
   where id = v_uid;
  perform pg_temp.fake_upload('profile-media', v_uid || '/p1.jpg');
  insert into public.profile_media (user_id, kind, storage_path) values (v_uid, 'photo', v_uid || '/p1.jpg');
  if p_submitted then
    perform pg_temp.fake_upload('verification', v_uid || '/selfie.jpg');
    insert into public.verification_submissions (user_id, selfie_path) values (v_uid, v_uid || '/selfie.jpg');
  end if;
end $$;

create function pg_temp.setup_boy(p_user text, p_name text) returns void language plpgsql as $$
begin
  update public.profiles
     set role = 'boy', first_name = p_name, birth_date = '1999-05-05', city = 'Noida', area = 'Sector 62',
         good_for = array['gym', 'trek'], verification_status = 'approved', waitlist_status = 'waiting',
         onboarding_step = 'done', onboarded_at = now()
   where id = pg_temp.u(p_user);
end $$;

select pg_temp.setup_girl('xb', 'Bela', true);
select pg_temp.setup_girl('xr', 'Rhea', true);
select pg_temp.setup_girl('xq', 'Qamar', true);
select pg_temp.setup_girl('xc', 'Chhavi', true);
select pg_temp.setup_boy('rp', 'Raman');
select pg_temp.setup_girl('adm', 'Admin', true);
update public.profiles set is_admin = true where id = pg_temp.u('adm');
select pg_temp.setup_girl('gu', 'Uma', true);
select pg_temp.setup_boy('bu1', 'Aditya');
select pg_temp.setup_boy('bu2', 'Bhavesh');
select pg_temp.setup_boy('bu3', 'Chirag');
select pg_temp.setup_girl('ii', 'Ira', false, true);
select pg_temp.setup_girl('in1', 'Juhi', false, true);
select pg_temp.setup_girl('in2', 'Kiran', false, true);
select pg_temp.setup_girl('in3', 'Lina', false, true);
select pg_temp.setup_girl('ibn', 'Mira', false, true);
select pg_temp.setup_girl('inb', 'Nidhi', false, true);
select pg_temp.setup_girl('dw', 'Diya', true);

-- ---------------------------------------------------------------------------
-- 1. Ban evasion
-- ---------------------------------------------------------------------------

-- 1a. A banned user deletes: the sha256 of her lowercased, trimmed email is kept as 'banned'.
update public.profiles set is_banned = true, hidden_for_review = true where id = pg_temp.u('xb');
select pg_temp.act_as(pg_temp.u('xb'));
select public.delete_my_account();
reset role;
select set_config('request.jwt.claims', '', true);
do $$
declare
  v_hash text := pg_temp.h('acct-test-xb@example.com');
begin
  if exists (select 1 from auth.users where id = pg_temp.u('xb')) then
    raise exception 'FAIL: banned user''s account not deleted';
  end if;
  if v_hash !~ '^[0-9a-f]{64}$' then raise exception 'FAIL: setup — expected hash is not sha256 hex'; end if;
  if (select kind from public.restricted_identities where email_hash = v_hash) is distinct from 'banned' then
    raise exception 'FAIL: deleting a banned account did not keep the email hash as banned';
  end if;
  if public.email_hash('  ACCT-Test-XB@Example.COM ') is distinct from v_hash then
    raise exception 'FAIL: email_hash does not lowercase and trim';
  end if;
  if (select count(*) from public.restricted_identities r
       where r.email_hash = v_hash and r.created_at = now()) <> 1 then
    raise exception 'FAIL: restricted_identities row shape';
  end if;
end $$;

-- 1b. She signs up again with the same email in a different case and with spaces: banned and hidden from the start.
select pg_temp.new_user('xb2', '  ACCT-Test-XB@Example.COM ');
do $$
begin
  if (select is_banned from public.profiles where id = pg_temp.u('xb2')) is distinct from true
     or (select hidden_for_review from public.profiles where id = pg_temp.u('xb2')) is distinct from true then
    raise exception 'FAIL: returning banned user does not start banned and hidden';
  end if;
end $$;

-- 1c. A clean user (only a dismissed report) deletes: nothing kept, and her return is normal.
insert into public.reports (reporter_id, reported_id, reason, status)
values (pg_temp.u('rp'), pg_temp.u('xc'), 'other', 'dismissed');
select pg_temp.act_as(pg_temp.u('xc'));
select public.delete_my_account();
reset role;
select pg_temp.new_user('xc2', 'ACCT-TEST-XC@example.com');
do $$
begin
  if exists (select 1 from auth.users where id = pg_temp.u('xc')) then
    raise exception 'FAIL: clean user''s account not deleted';
  end if;
  if exists (select 1 from public.restricted_identities where email_hash = pg_temp.h('acct-test-xc@example.com')) then
    raise exception 'FAIL: deleting a clean account kept her email hash';
  end if;
  if (select is_banned or hidden_for_review from public.profiles where id = pg_temp.u('xc2')) is distinct from false then
    raise exception 'FAIL: a clean user''s return is flagged';
  end if;
end $$;
select pg_temp.setup_girl('xc2', 'Chhavi', false, true);

-- 1d. A user with an open report deletes: kept as 'reported'.
insert into public.reports (reporter_id, reported_id, reason)
values (pg_temp.u('rp'), pg_temp.u('xr'), 'abuse');
select pg_temp.act_as(pg_temp.u('xr'));
select public.delete_my_account();
reset role;
do $$
begin
  if (select kind from public.restricted_identities where email_hash = pg_temp.h('acct-test-xr@example.com'))
     is distinct from 'reported' then
    raise exception 'FAIL: deleting a reported account did not keep the email hash as reported';
  end if;
end $$;

-- She comes back: held for review, not banned.
select pg_temp.new_user('xr2', 'ACCT-TEST-XR@EXAMPLE.COM');
do $$
begin
  if (select is_banned from public.profiles where id = pg_temp.u('xr2')) is distinct from false
     or (select hidden_for_review from public.profiles where id = pg_temp.u('xr2')) is distinct from true then
    raise exception 'FAIL: returning reported user should be hidden for review but not banned';
  end if;
end $$;

-- She onboards through the app's RPCs.
select pg_temp.act_as(pg_temp.u('xr2'));
select public.set_my_role('girl');
reset role;
select pg_temp.fake_upload('verification', pg_temp.u('xr2') || '/selfie.jpg');
select pg_temp.fake_upload('verification', pg_temp.u('xr2') || '/video-selfie.mp4');
select pg_temp.fake_upload('profile-media', pg_temp.u('xr2') || '/p1.jpg');
select pg_temp.act_as(pg_temp.u('xr2'));
select public.submit_verification();
insert into public.profile_media (user_id, kind, storage_path) values (pg_temp.u('xr2'), 'photo', pg_temp.u('xr2') || '/p1.jpg');

select pg_temp.act_as(pg_temp.u('adm'));
do $$
begin
  if public.admin_queue() @> jsonb_build_array(jsonb_build_object('user_id', pg_temp.u('xr2'))) then
    raise exception 'FAIL: admin_queue lists a user who has not finished onboarding';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('xr2'));
select public.save_profile('Rhea', '2000-01-01', 'Sector 18', 'Noida', array['gym']);

select pg_temp.act_as(pg_temp.u('adm'));
do $$
declare
  q jsonb := public.admin_queue();
  e jsonb;
begin
  select x into e from jsonb_array_elements(q) x where x->>'user_id' = pg_temp.u('xr2')::text;
  if e is null then raise exception 'FAIL: returning reported user missing from admin_queue'; end if;
  if e->'returning' is distinct from '"reported"'::jsonb then
    raise exception 'FAIL: admin_queue returning should be "reported": %', e->'returning';
  end if;
  select x into e from jsonb_array_elements(q) x where x->>'user_id' = pg_temp.u('xc2')::text;
  if e is null or e->'returning' is distinct from 'null'::jsonb then
    raise exception 'FAIL: a clean returning user should be in admin_queue with returning null: %', e;
  end if;
end $$;

-- Approval lifts the hold when no new report is open.
select public.admin_review(pg_temp.u('xr2'), true);
reset role;
do $$
begin
  if (select hidden_for_review from public.profiles where id = pg_temp.u('xr2')) is distinct from false
     or (select verification_status from public.profiles where id = pg_temp.u('xr2')) is distinct from 'approved' then
    raise exception 'FAIL: approving a returning reported user did not clear hidden_for_review';
  end if;
end $$;

-- 1e. Another reported user deletes and returns, and is reported again before approval: the hold stays.
insert into public.reports (reporter_id, reported_id, reason)
values (pg_temp.u('rp'), pg_temp.u('xq'), 'fake');
select pg_temp.act_as(pg_temp.u('xq'));
select public.delete_my_account();
reset role;
select pg_temp.new_user('xq2', ' acct-test-XQ@example.com');
select pg_temp.setup_girl('xq2', 'Qamar', false, true);
with r as (insert into public.reports (reporter_id, reported_id, reason)
           values (pg_temp.u('rp'), pg_temp.u('xq2'), 'abuse') returning id)
select pg_temp.keep('rep_xq2', (select id from r));

select pg_temp.act_as(pg_temp.u('adm'));
do $$
begin
  if not public.admin_queue() @> jsonb_build_array(jsonb_build_object('user_id', pg_temp.u('xq2'), 'returning', 'reported')) then
    raise exception 'FAIL: second returning reported user not flagged in admin_queue';
  end if;
end $$;
select public.admin_review(pg_temp.u('xq2'), true);
reset role;
do $$
begin
  if (select hidden_for_review from public.profiles where id = pg_temp.u('xq2')) is distinct from true then
    raise exception 'FAIL: approval cleared hidden_for_review although a new report is open';
  end if;
  if (select verification_status from public.profiles where id = pg_temp.u('xq2')) is distinct from 'approved' then
    raise exception 'FAIL: setup — xq2 should be approved';
  end if;
end $$;

-- 1f. She is banned over the new report and deletes again: 'reported' is upgraded to 'banned'.
select pg_temp.act_as(pg_temp.u('adm'));
select public.admin_resolve_report(pg_temp.v('rep_xq2'), 'ban', 'Repeat abuse');
select pg_temp.act_as(pg_temp.u('xq2'));
select public.delete_my_account();
reset role;
do $$
begin
  if (select kind from public.restricted_identities where email_hash = pg_temp.h('acct-test-xq@example.com'))
     is distinct from 'banned' then
    raise exception 'FAIL: reported identity not upgraded to banned';
  end if;
end $$;
select pg_temp.new_user('xq3', 'Acct-Test-XQ@Example.com');
do $$
begin
  if (select is_banned and hidden_for_review from public.profiles where id = pg_temp.u('xq3')) is distinct from true then
    raise exception 'FAIL: return after the upgrade should start banned and hidden';
  end if;
end $$;

-- A later deletion while only reported never downgrades a banned identity.
update public.profiles set is_banned = false where id = pg_temp.u('xq3');
insert into public.reports (reporter_id, reported_id, reason) values (pg_temp.u('rp'), pg_temp.u('xq3'), 'other');
select pg_temp.act_as(pg_temp.u('xq3'));
select public.delete_my_account();
reset role;
do $$
begin
  if (select kind from public.restricted_identities where email_hash = pg_temp.h('acct-test-xq@example.com'))
     is distinct from 'banned' then
    raise exception 'FAIL: a reported deletion downgraded a banned identity';
  end if;
  if (select count(*) from public.restricted_identities
       where email_hash in (pg_temp.h('acct-test-xb@example.com'), pg_temp.h('acct-test-xr@example.com'),
                            pg_temp.h('acct-test-xq@example.com'), pg_temp.h('acct-test-xc@example.com'))) <> 3 then
    raise exception 'FAIL: restricted_identities should hold exactly xb, xr, xq';
  end if;
end $$;

-- 1g. Nobody but postgres / service role reads the table or calls email_hash.
select pg_temp.act_as(pg_temp.u('gu'));
select pg_temp.expect_error('select * from public.restricted_identities', '42501', 'authenticated reads restricted_identities');
select pg_temp.expect_error('select public.email_hash(''a@b.c'')', '42501', 'authenticated calls email_hash');
select pg_temp.expect_error('insert into public.restricted_identities (email_hash, kind) values (''x'', ''banned'')', '42501',
  'authenticated writes restricted_identities');
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select pg_temp.expect_error('select * from public.restricted_identities', '42501', 'anon reads restricted_identities');
select pg_temp.expect_error('select public.email_hash(''a@b.c'')', '42501', 'anon calls email_hash');
reset role;

-- ---------------------------------------------------------------------------
-- 2. Unread
-- ---------------------------------------------------------------------------
with f as (insert into public.friendships (girl_id, boy_id, status) values (pg_temp.u('gu'), pg_temp.u('bu1'), 'active') returning id)
select pg_temp.keep('f_act', (select id from f));
with f as (insert into public.friendships (girl_id, boy_id, status) values (pg_temp.u('gu'), pg_temp.u('bu2'), 'frozen') returning id)
select pg_temp.keep('f_frz', (select id from f));
with f as (insert into public.friendships (girl_id, boy_id, status, ended_at)
           values (pg_temp.u('gu'), pg_temp.u('bu3'), 'ended', now()) returning id)
select pg_temp.keep('f_end', (select id from f));
update public.friendships
   set girl_last_read_at = now() - interval '3 hours', boy_last_read_at = now() - interval '3 hours'
 where girl_id = pg_temp.u('gu');

insert into public.messages (friendship_id, sender_id, kind, body, created_at)
values (pg_temp.v('f_act'), pg_temp.u('bu1'), 'text', 'act 1', now() - interval '2 hours'),
       (pg_temp.v('f_act'), pg_temp.u('gu'), 'text', 'act mine', now() - interval '90 minutes'),
       (pg_temp.v('f_act'), pg_temp.u('bu1'), 'text', 'act 2', now() - interval '1 hour'),
       (pg_temp.v('f_frz'), pg_temp.u('bu2'), 'text', 'frz 1', now() - interval '150 minutes'),
       (pg_temp.v('f_frz'), pg_temp.u('bu2'), 'text', 'frz 2', now() - interval '100 minutes'),
       (pg_temp.v('f_frz'), pg_temp.u('bu2'), 'text', 'frz 3', now() - interval '50 minutes'),
       (pg_temp.v('f_end'), pg_temp.u('bu3'), 'text', 'end 1', now() - interval '1 hour');

select pg_temp.act_as(pg_temp.u('gu'));
do $$
declare
  c jsonb := public.my_chats()->'chats';
  v_sum integer := (select sum((x->>'unread')::int) from jsonb_array_elements(c) x);
begin
  if public.my_unread_count() is distinct from v_sum then
    raise exception 'FAIL: my_unread_count % differs from the my_chats sum %', public.my_unread_count(), v_sum;
  end if;
  if v_sum is distinct from 5 then
    raise exception 'FAIL: unread sum should be 5 (2 active + 3 frozen), got %', v_sum;
  end if;
  if (select (x->>'unread')::int from jsonb_array_elements(c) x where x->>'friendship_id' = pg_temp.v('f_frz')::text)
     is distinct from 3 then
    raise exception 'FAIL: frozen chat should show 3 unread';
  end if;
  if c @> jsonb_build_array(jsonb_build_object('friendship_id', pg_temp.v('f_end'))) then
    raise exception 'FAIL: ended chat listed in my_chats';
  end if;
end $$;

-- The marker moves to the newest message in the chat (not now()).
select public.mark_chat_read(pg_temp.v('f_frz'));
reset role;
do $$
begin
  if (select girl_last_read_at from public.friendships where id = pg_temp.v('f_frz'))
     is distinct from now() - interval '50 minutes' then
    raise exception 'FAIL: girl marker should be the newest message time, got %',
      (select girl_last_read_at from public.friendships where id = pg_temp.v('f_frz'));
  end if;
  if (select boy_last_read_at from public.friendships where id = pg_temp.v('f_frz'))
     is distinct from now() - interval '3 hours' then
    raise exception 'FAIL: girl''s mark_chat_read moved the boy''s marker';
  end if;
end $$;
select pg_temp.act_as(pg_temp.u('gu'));
do $$
begin
  if public.my_unread_count() <> 2 then
    raise exception 'FAIL: unread after reading the frozen chat should be 2, got %', public.my_unread_count();
  end if;
end $$;

-- The boy reads the active chat: his marker goes to the newest message (his own, 1 hour ago).
select pg_temp.act_as(pg_temp.u('bu1'));
select public.mark_chat_read(pg_temp.v('f_act'));
reset role;
do $$
begin
  if (select boy_last_read_at from public.friendships where id = pg_temp.v('f_act')) is distinct from now() - interval '1 hour'
     or (select girl_last_read_at from public.friendships where id = pg_temp.v('f_act')) is distinct from now() - interval '3 hours' then
    raise exception 'FAIL: boy''s mark_chat_read set the wrong markers';
  end if;
end $$;

-- Never backwards: her marker is already past the newest message.
update public.friendships set girl_last_read_at = now() - interval '30 minutes' where id = pg_temp.v('f_act');
insert into public.messages (friendship_id, sender_id, kind, body, created_at)
values (pg_temp.v('f_act'), pg_temp.u('bu1'), 'text', 'late old one', now() - interval '40 minutes');
select pg_temp.act_as(pg_temp.u('gu'));
select public.mark_chat_read(pg_temp.v('f_act'));
reset role;
do $$
begin
  if (select girl_last_read_at from public.friendships where id = pg_temp.v('f_act'))
     is distinct from now() - interval '30 minutes' then
    raise exception 'FAIL: mark_chat_read moved the marker backwards';
  end if;
end $$;

-- Someone else's chat: nothing changes.
select pg_temp.act_as(pg_temp.u('bu2'));
select public.mark_chat_read(pg_temp.v('f_act'));
select pg_temp.act_as(pg_temp.u('dw'));
select public.mark_chat_read(pg_temp.v('f_act'));
reset role;
do $$
begin
  if (select girl_last_read_at from public.friendships where id = pg_temp.v('f_act')) is distinct from now() - interval '30 minutes'
     or (select boy_last_read_at from public.friendships where id = pg_temp.v('f_act')) is distinct from now() - interval '1 hour' then
    raise exception 'FAIL: a non-participant''s mark_chat_read changed the markers';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Invites: the inviter is paid only once verified too
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('ii'));
select pg_temp.keep_text('code_ii', public.my_invite()->>'code');
select pg_temp.act_as(pg_temp.u('in1'));
select public.redeem_invite(pg_temp.vt('code_ii'));
select pg_temp.act_as(pg_temp.u('in2'));
select public.redeem_invite(pg_temp.vt('code_ii'));
select pg_temp.act_as(pg_temp.u('in3'));
select public.redeem_invite(pg_temp.vt('code_ii'));
reset role;

-- Invitees approved while the inviter is still unverified (in1 twice).
select public.apply_review(pg_temp.u('in1'), true, false, null);
select public.apply_review(pg_temp.u('in2'), true, false, null);
select public.apply_review(pg_temp.u('in1'), true, false, null);
do $$
declare
  n text;
begin
  foreach n in array array['in1', 'in2'] loop
    if (select count(*) from public.coin_ledger where user_id = pg_temp.u(n) and reason = 'invite') <> 1
       or not exists (select 1 from public.coin_ledger where user_id = pg_temp.u(n) and reason = 'invite'
                       and delta = 50 and ref_id = pg_temp.u('ii'))
       or (select count(*) from public.coin_ledger where user_id = pg_temp.u(n) and reason = 'welcome') <> 1 then
      raise exception 'FAIL: invitee % should have one +50 invite and one welcome row', n;
    end if;
  end loop;
  if exists (select 1 from public.coin_ledger where user_id = pg_temp.u('ii')) then
    raise exception 'FAIL: unverified inviter got coins';
  end if;
end $$;

-- The inviter is approved (twice): +50 per verified invitee, once; nothing yet for the pending in3.
select public.apply_review(pg_temp.u('ii'), true, false, null);
select public.apply_review(pg_temp.u('ii'), true, false, null);
do $$
begin
  if (select count(*) from public.coin_ledger where user_id = pg_temp.u('ii') and reason = 'invite') <> 2
     or (select count(*) from public.coin_ledger where user_id = pg_temp.u('ii') and reason = 'invite' and delta = 50
           and ref_id in (pg_temp.u('in1'), pg_temp.u('in2'))) <> 2 then
    raise exception 'FAIL: inviter approved later should get +50 for each of 2 verified invitees, once';
  end if;
  if (select count(*) from public.coin_ledger where user_id = pg_temp.u('ii') and reason = 'welcome') <> 1 then
    raise exception 'FAIL: inviter welcome coins';
  end if;
  if (select count(*) from public.coin_ledger where reason = 'invite' and user_id in (pg_temp.u('in1'), pg_temp.u('in2'))) <> 2 then
    raise exception 'FAIL: approving the inviter paid the invitees again';
  end if;
end $$;

-- A third invitee approved after the inviter is verified: both paid at once.
select public.apply_review(pg_temp.u('in3'), true, false, null);
select public.apply_review(pg_temp.u('in3'), true, false, null);
do $$
begin
  if (select count(*) from public.coin_ledger where user_id = pg_temp.u('ii') and reason = 'invite') <> 3
     or not exists (select 1 from public.coin_ledger where user_id = pg_temp.u('ii') and reason = 'invite' and ref_id = pg_temp.u('in3')) then
    raise exception 'FAIL: verified inviter not paid for the third invitee';
  end if;
  if (select count(*) from public.coin_ledger where user_id = pg_temp.u('in3') and reason = 'invite') <> 1 then
    raise exception 'FAIL: third invitee not paid once';
  end if;
  if public.coin_balance(pg_temp.u('ii')) <> 180 then
    raise exception 'FAIL: inviter balance should be 30 + 3 x 50 = 180, got %', public.coin_balance(pg_temp.u('ii'));
  end if;
end $$;

-- A banned inviter: nothing for anyone; a banned user's approval grants no welcome coins.
select pg_temp.act_as(pg_temp.u('ibn'));
select pg_temp.keep_text('code_ibn', public.my_invite()->>'code');
select pg_temp.act_as(pg_temp.u('inb'));
select public.redeem_invite(pg_temp.vt('code_ibn'));
reset role;
update public.profiles set is_banned = true where id = pg_temp.u('ibn');
select public.apply_review(pg_temp.u('inb'), true, false, null);
select public.apply_review(pg_temp.u('ibn'), true, false, null);

select pg_temp.fake_upload('verification', pg_temp.u('xb2') || '/selfie.jpg');
insert into public.verification_submissions (user_id, selfie_path) values (pg_temp.u('xb2'), pg_temp.u('xb2') || '/selfie.jpg');
select public.apply_review(pg_temp.u('xb2'), true, false, null);
do $$
begin
  if exists (select 1 from public.coin_ledger where user_id = pg_temp.u('inb') and reason = 'invite') then
    raise exception 'FAIL: invitee of a banned inviter got invite coins';
  end if;
  if (select count(*) from public.coin_ledger where user_id = pg_temp.u('inb') and reason = 'welcome') <> 1 then
    raise exception 'FAIL: invitee of a banned inviter missed the welcome coins';
  end if;
  if exists (select 1 from public.coin_ledger where user_id = pg_temp.u('ibn')) then
    raise exception 'FAIL: banned inviter got coins (welcome or invite)';
  end if;
  if exists (select 1 from public.coin_ledger where user_id = pg_temp.u('xb2')) then
    raise exception 'FAIL: approving a returning banned user granted coins';
  end if;
  if (select hidden_for_review from public.profiles where id = pg_temp.u('xb2')) is distinct from true then
    raise exception 'FAIL: approving a banned user cleared hidden_for_review';
  end if;
end $$;

-- Banned users can't act (guard_actor trigger, discover_feed). ibn is a banned girl whose
-- verification apply_review just approved.
select pg_temp.act_as(pg_temp.u('ibn'));
select pg_temp.expect_error('select public.discover_feed(p_city => ''Noida'')', 'BANNED', 'banned girl opens discover');
select pg_temp.expect_error('select public.test_buy_coins(''c50'')', 'BANNED', 'banned girl buys coins');
-- The RPCs check other things first (is he available?), so test the guard on the tables directly:
-- as the table owner (no grant checks) but with her claims, the trigger still refuses.
reset role;
select pg_temp.expect_error(format('insert into public.friend_requests (girl_id, boy_id) values (%L, %L)', pg_temp.u('ibn'), pg_temp.u('bu1')),
                            'BANNED', 'banned girl inserts a friend request');
select pg_temp.expect_error(format('insert into public.questions (girl_id, boy_id, text) values (%L, %L, ''Free this Sunday?'')', pg_temp.u('ibn'), pg_temp.u('bu1')),
                            'BANNED', 'banned girl inserts a question');
select pg_temp.act_as(pg_temp.u('ibn'));
-- She can still start deleting her account (Play requires deletion for everyone).
select public.begin_account_deletion();
reset role;
select set_config('request.jwt.claims', '', true);
do $$
begin
  if (select deleting_at from public.profiles where id = pg_temp.u('ibn')) is null then
    raise exception 'FAIL: banned user could not start account deletion';
  end if;
end $$;

-- Every table users act on has the guard.
do $$
declare
  t text;
begin
  foreach t in array array[
    'coin_ledger', 'subscriptions', 'boosts',
    'verification_submissions', 'profile_media', 'voice_intros', 'video_intros',
    'questions', 'friend_requests', 'friendships', 'friendship_days', 'messages',
    'qotd_answers', 'photo_requests', 'media_unlocks', 'profile_tags', 'reports', 'profile_events'
  ] loop
    if not exists (select 1 from pg_trigger
                    where tgname = t || '_guard_actor' and tgrelid = ('public.' || t)::regclass and not tgisinternal) then
      raise exception 'FAIL: guard_actor trigger missing on %', t;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Deletion window
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select pg_temp.expect_error('select public.begin_account_deletion()', '42501', 'anon calls begin_account_deletion');
select pg_temp.expect_error('select public.deletion_window_open()', '42501', 'anon calls deletion_window_open');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated"}';
select pg_temp.expect_error('select public.begin_account_deletion()', 'NOT_AUTHENTICATED', 'begin_account_deletion without a user id');
reset role;

select pg_temp.act_as(pg_temp.u('dw'));
do $$
begin
  if public.deletion_window_open() then raise exception 'FAIL: window open before begin_account_deletion'; end if;
  if (select deleting_at from public.profiles where id = pg_temp.u('dw')) is not null then
    raise exception 'FAIL: setup — deleting_at already set';
  end if;
  perform public.begin_account_deletion();
  if (select deleting_at from public.profiles where id = pg_temp.u('dw')) is distinct from now() then
    raise exception 'FAIL: begin_account_deletion did not set deleting_at to now()';
  end if;
  if not public.deletion_window_open() then raise exception 'FAIL: window closed right after begin_account_deletion'; end if;
end $$;
select pg_temp.expect_error('update public.profiles set deleting_at = now()', '42501', 'user writes deleting_at directly');

-- Only her own window counts.
select pg_temp.act_as(pg_temp.u('gu'));
do $$
begin
  if public.deletion_window_open() then raise exception 'FAIL: another user''s window counts for her'; end if;
end $$;

-- Deletion is one-way: the window never expires, the account is locked and hidden, and
-- delete_my_account still works through the guard (cascades run inside other triggers).
reset role;
update public.profiles set deleting_at = now() - interval '2 days' where id = pg_temp.u('dw');
select pg_temp.act_as(pg_temp.u('dw'));
do $$
begin
  if not public.deletion_window_open() then raise exception 'FAIL: deletion window closed after 2 days'; end if;
end $$;
select pg_temp.expect_error('select public.test_buy_coins(''c50'')', 'ACCOUNT_CLOSING', 'closing account buys coins');
reset role;
select set_config('request.jwt.claims', '', true);
do $$
begin
  if (select hidden_for_review from public.profiles where id = pg_temp.u('dw')) is distinct from true then
    raise exception 'FAIL: begin_account_deletion did not hide the profile';
  end if;
end $$;
select pg_temp.act_as(pg_temp.u('dw'));
select public.delete_my_account();
reset role;
do $$
begin
  if exists (select 1 from auth.users where id = pg_temp.u('dw')) then
    raise exception 'FAIL: a closing account could not finish deleting';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5. Indexes and privileges
-- ---------------------------------------------------------------------------
do $$
declare
  v_expected text[] := array[
    'CREATE INDEX messages_sender_idx ON public.messages USING btree (sender_id, created_at DESC)',
    'CREATE INDEX messages_visible_to_idx ON public.messages USING btree (visible_to) WHERE (visible_to IS NOT NULL)',
    'CREATE INDEX reports_reporter_idx ON public.reports USING btree (reporter_id, created_at DESC)',
    'CREATE INDEX reports_reported_idx ON public.reports USING btree (reported_id)',
    'CREATE INDEX profiles_invited_by_idx ON public.profiles USING btree (invited_by) WHERE (invited_by IS NOT NULL)'];
  d text;
begin
  foreach d in array v_expected loop
    if not exists (select 1 from pg_indexes where schemaname = 'public' and indexdef = d) then
      raise exception 'FAIL: index missing: %', d;
    end if;
  end loop;

  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')) then
    raise exception 'FAIL: anon can execute a public function';
  end if;
  if has_function_privilege('authenticated', 'public.email_hash(text)', 'execute')
     or has_function_privilege('authenticated', 'public.handle_new_user()', 'execute')
     or has_function_privilege('authenticated', 'public.apply_review(uuid, boolean, boolean, text)', 'execute') then
    raise exception 'FAIL: an internal function is executable by authenticated';
  end if;
  if not has_function_privilege('authenticated', 'public.begin_account_deletion()', 'execute')
     or not has_function_privilege('authenticated', 'public.deletion_window_open()', 'execute') then
    raise exception 'FAIL: deletion window functions not executable by authenticated';
  end if;
  if has_table_privilege('authenticated', 'public.restricted_identities', 'select')
     or has_table_privilege('anon', 'public.restricted_identities', 'select') then
    raise exception 'FAIL: restricted_identities readable by users';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 6. report_profile (frame 12: Report on a boy's profile, before any chat)
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select pg_temp.expect_error(format('select public.report_profile(%L::uuid, ''fake'')', pg_temp.u('bu2')), '42501', 'anon reports a profile');
reset role;
select set_config('request.jwt.claims', '', true);

select pg_temp.act_as(pg_temp.u('bu1'));
select pg_temp.expect_error(format('select public.report_profile(%L::uuid, ''fake'')', pg_temp.u('bu2')), 'GIRLS_ONLY', 'a boy reports a profile');
reset role;
select pg_temp.act_as(pg_temp.u('gu'));
select pg_temp.expect_error(format('select public.report_profile(%L::uuid, ''fake'')', pg_temp.u('adm')), 'INVALID_USER', 'a girl reports a girl');
select pg_temp.expect_error(format('select public.report_profile(%L::uuid, ''fake'')', pg_temp.u('gu')), 'INVALID_USER', 'a girl reports herself');
select pg_temp.expect_error('select public.report_profile(null, ''fake'')', 'INVALID_USER', 'report without a user');
select public.report_profile(pg_temp.u('bu2'), 'fake', '  Photos look stolen  ', true);
reset role;
select set_config('request.jwt.claims', '', true);
do $$
begin
  if not exists (select 1 from public.reports
                  where reporter_id = pg_temp.u('gu') and reported_id = pg_temp.u('bu2') and friendship_id is null
                    and reason = 'fake' and details = 'Photos look stolen' and also_block and status = 'open') then
    raise exception 'FAIL: report_profile did not store the report';
  end if;
  if (select hidden_for_review from public.profiles where id = pg_temp.u('bu2')) is distinct from true then
    raise exception 'FAIL: reported boy not hidden for review';
  end if;
  if not exists (select 1 from public.blocks where blocker_id = pg_temp.u('gu') and blocked_id = pg_temp.u('bu2')) then
    raise exception 'FAIL: report_profile with block did not block';
  end if;
end $$;

do $$ begin raise notice 'ALL ACCOUNT SAFETY CHECKS PASSED'; end $$;
select 'ALL ACCOUNT SAFETY CHECKS PASSED' as result;

rollback;
