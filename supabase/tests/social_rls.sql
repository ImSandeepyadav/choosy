-- RLS / RPC checks for Modules 3–7 (migrations *_coins, *_social, *_admin).
-- Run the whole file against the linked database. Everything is rolled back.
-- Any failed check raises an exception; success ends with
-- 'ALL SOCIAL CHECKS PASSED'.
--
-- Test users (all soc-test-*@example.com) live in Faridabad and Ghaziabad, which no real
-- user may use (checked below), so feed / waitlist assertions are unaffected by real data.
--   Faridabad girls: g1 Naina (main), g2 Isha (third user), g3 Meera (verification pending),
--                    g4 Riya, g5 Tara, g6 Zoya (fill Dev's slots)
--   admin: profiles.is_admin = true
--   Faridabad boys:  b1 Rohit (main, live), b2 Arjun (waitlisted), b3 Kabir (voice intro pending),
--                    b4 Dev (3 slots used), b5 Vikram (blocked by Naina), b6 Sahil (pending request
--                    from Naina), b7..b12 live boys for request limits / boost
--   Ghaziabad (waitlist): gw1 verified girl, gw2 pending girl, bw0 admitted boy,
--                    bw1..bw3 waiting boys (oldest first), bwp waiting but not verified (oldest)

begin;

-- Helper: test user name -> fixed id.
create function pg_temp.u(p_name text) returns uuid language plpgsql immutable as $$
declare
  v_suffix text := case p_name
    when 'g1' then '01' when 'g2' then '02' when 'g3' then '03' when 'g4' then '04'
    when 'g5' then '05' when 'g6' then '06' when 'admin' then '07'
    when 'b1' then '11' when 'b2' then '12' when 'b3' then '13' when 'b4' then '14'
    when 'b5' then '15' when 'b6' then '16' when 'b7' then '17' when 'b8' then '18'
    when 'b9' then '19' when 'b10' then '1a' when 'b11' then '1b' when 'b12' then '1c'
    when 'gw1' then '21' when 'gw2' then '22' when 'bw0' then '23' when 'bw1' then '24'
    when 'bw2' then '25' when 'bw3' then '26' when 'bwp' then '27' end;
begin
  if v_suffix is null then raise exception 'unknown test user %', p_name; end if;
  return ('00000000-0000-4000-c000-0000000000' || v_suffix)::uuid;
end $$;

-- Fake users. Profiles come from handle_new_user.
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select pg_temp.u(n), '00000000-0000-0000-0000-000000000000'::uuid, 'authenticated', 'authenticated',
       'soc-test-' || n || '@example.com', '{}'::jsonb, '{}'::jsonb, now(), now()
  from unnest(array['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'admin',
                    'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'b10', 'b11', 'b12',
                    'gw1', 'gw2', 'bw0', 'bw1', 'bw2', 'bw3', 'bwp']) n;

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

-- Helpers: remember an id created during the run (transaction-local setting) and read it back.
create function pg_temp.keep(p_key text, p_val uuid) returns void language plpgsql as $$
begin
  if p_val is null then raise exception 'FAIL: nothing to remember for %', p_key; end if;
  perform set_config('soc.' || p_key, p_val::text, true);
end $$;

create function pg_temp.v(p_key text) returns uuid language sql stable as $$
  select current_setting('soc.' || p_key)::uuid;
$$;

grant execute on function pg_temp.act_as(uuid) to authenticated, anon;
grant execute on function pg_temp.expect_error(text, text, text) to authenticated, anon;
grant execute on function pg_temp.u(text) to authenticated, anon;
grant execute on function pg_temp.keep(text, uuid) to authenticated;
grant execute on function pg_temp.v(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Setup (as postgres): fully onboarded users
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from public.profiles p join auth.users u on u.id = p.id
              where p.city in ('Faridabad', 'Ghaziabad') and u.email not like 'soc-test-%') then
    raise exception 'FAIL: a real user lives in Faridabad or Ghaziabad; pick other test cities';
  end if;
end $$;

create function pg_temp.setup_girl(p_user text, p_name text, p_city text, p_verified boolean)
returns void language plpgsql as $$
declare
  v_uid uuid := pg_temp.u(p_user);
begin
  update public.profiles
     set role = 'girl', first_name = p_name, birth_date = '2000-02-02', city = p_city, area = 'Sector 21',
         looking_for = array['gym', 'trip'],
         verification_status = (case when p_verified then 'approved' else 'pending' end)::public.verification_status,
         waitlist_status = 'not_applicable', onboarding_step = 'done', onboarded_at = now()
   where id = v_uid;
  perform pg_temp.fake_upload('profile-media', v_uid || '/p1.jpg');
  insert into public.profile_media (user_id, kind, storage_path) values (v_uid, 'photo', v_uid || '/p1.jpg');
end $$;

create function pg_temp.setup_boy(p_user text, p_name text, p_city text, p_admitted boolean,
                                  p_voice public.review_status, p_onboarded timestamptz default now(),
                                  p_verified boolean default true)
returns void language plpgsql as $$
declare
  v_uid uuid := pg_temp.u(p_user);
begin
  update public.profiles
     set role = 'boy', first_name = p_name, birth_date = '1999-05-05', city = p_city, area = 'Sector 15',
         good_for = array['gym', 'trek'],
         verification_status = (case when p_verified then 'approved' else 'pending' end)::public.verification_status,
         waitlist_status = (case when p_admitted then 'admitted' else 'waiting' end)::public.waitlist_status,
         admitted_at = case when p_admitted then now() end,
         onboarding_step = 'done', onboarded_at = p_onboarded
   where id = v_uid;
  perform pg_temp.fake_upload('profile-media', v_uid || '/p1.jpg');
  insert into public.profile_media (user_id, kind, storage_path) values (v_uid, 'photo', v_uid || '/p1.jpg');
  if p_voice is not null then
    perform pg_temp.fake_upload('voice-intros', v_uid || '/intro.m4a');
    insert into public.voice_intros (user_id, question, storage_path, duration_ms, status)
    values (v_uid, 'What do your friends remember you for?', v_uid || '/intro.m4a', 12000, p_voice);
  end if;
end $$;

select pg_temp.setup_girl('g1', 'Naina', 'Faridabad', true);
select pg_temp.setup_girl('g2', 'Isha', 'Faridabad', true);
select pg_temp.setup_girl('g3', 'Meera', 'Faridabad', false);
select pg_temp.setup_girl('g4', 'Riya', 'Faridabad', true);
select pg_temp.setup_girl('g5', 'Tara', 'Faridabad', true);
select pg_temp.setup_girl('g6', 'Zoya', 'Faridabad', true);
update public.profiles set is_admin = true, first_name = 'Admin' where id = pg_temp.u('admin');

select pg_temp.setup_boy('b1', 'Rohit', 'Faridabad', true, 'approved');
select pg_temp.setup_boy('b2', 'Arjun', 'Faridabad', false, 'approved');
select pg_temp.setup_boy('b3', 'Kabir', 'Faridabad', true, 'pending');
select pg_temp.setup_boy('b4', 'Dev', 'Faridabad', true, 'approved');
select pg_temp.setup_boy('b5', 'Vikram', 'Faridabad', true, 'approved');
select pg_temp.setup_boy('b6', 'Sahil', 'Faridabad', true, 'approved');
select pg_temp.setup_boy('b7', 'Aman', 'Faridabad', true, 'approved');
select pg_temp.setup_boy('b8', 'Karan', 'Faridabad', true, 'approved');
select pg_temp.setup_boy('b9', 'Nikhil', 'Faridabad', true, 'approved');
select pg_temp.setup_boy('b10', 'Varun', 'Faridabad', true, 'approved');
select pg_temp.setup_boy('b11', 'Yash', 'Faridabad', true, 'approved');
select pg_temp.setup_boy('b12', 'Rahul', 'Faridabad', true, 'approved');

select pg_temp.setup_girl('gw1', 'Pooja', 'Ghaziabad', true);
select pg_temp.setup_girl('gw2', 'Sana', 'Ghaziabad', false);
select pg_temp.setup_boy('bw0', 'Manav', 'Ghaziabad', true, 'approved', now() - interval '10 days');
select pg_temp.setup_boy('bwp', 'Ishaan', 'Ghaziabad', false, 'approved', now() - interval '5 days', false);
select pg_temp.setup_boy('bw1', 'Neel', 'Ghaziabad', false, 'approved', now() - interval '4 days');
select pg_temp.setup_boy('bw2', 'Om', 'Ghaziabad', false, 'approved', now() - interval '3 days');
select pg_temp.setup_boy('bw3', 'Parth', 'Ghaziabad', false, 'approved', now() - interval '2 days');

do $$
begin
  if not (public.boy_is_live(pg_temp.u('b1')) and public.boy_is_live(pg_temp.u('b4'))
          and public.boy_is_live(pg_temp.u('b5')) and public.boy_is_live(pg_temp.u('b6'))
          and public.boy_is_live(pg_temp.u('b7'))) then
    raise exception 'FAIL: setup boys are not live';
  end if;
  if public.boy_is_live(pg_temp.u('b2')) or public.boy_is_live(pg_temp.u('b3')) then
    raise exception 'FAIL: waitlisted boy / boy without an approved voice intro counts as live';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 4. Friend requests: accept opens a Level 1 chat; 4th accept -> SLOTS_FULL; decline
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g2'));
select pg_temp.keep('req_g2_b4', (public.send_friend_request(pg_temp.u('b4'))->>'id')::uuid);
select pg_temp.act_as(pg_temp.u('g4'));
select pg_temp.keep('req_g4_b4', (public.send_friend_request(pg_temp.u('b4'))->>'id')::uuid);
select pg_temp.act_as(pg_temp.u('g5'));
select pg_temp.keep('req_g5_b4', (public.send_friend_request(pg_temp.u('b4'))->>'id')::uuid);
select pg_temp.act_as(pg_temp.u('g6'));
select pg_temp.keep('req_g6_b4', (public.send_friend_request(pg_temp.u('b4'))->>'id')::uuid);

select pg_temp.act_as(pg_temp.u('b4'));
select public.respond_friend_request(pg_temp.v('req_g4_b4'), true);
select public.respond_friend_request(pg_temp.v('req_g5_b4'), true);
select public.respond_friend_request(pg_temp.v('req_g6_b4'), true);
do $$
begin
  if (select count(*) from public.friendships
       where boy_id = pg_temp.u('b4') and status = 'active' and level = 1) <> 3 then
    raise exception 'FAIL: accepting did not create Level 1 friendships';
  end if;
  if not exists (select 1 from public.messages m join public.friendships f on f.id = m.friendship_id
                  where f.girl_id = pg_temp.u('g4') and f.boy_id = pg_temp.u('b4')
                    and m.kind = 'system' and m.sender_id is null and m.body = 'Riya started the chat') then
    raise exception 'FAIL: accept did not post the "started the chat" system message';
  end if;
  if (select status from public.friend_requests where id = pg_temp.v('req_g4_b4')) is distinct from 'accepted' then
    raise exception 'FAIL: accepted request not marked accepted';
  end if;
  if (public.boy_inbox()->>'slots_used')::int <> 3 then
    raise exception 'FAIL: boy_inbox slots_used should be 3';
  end if;
end $$;
select pg_temp.expect_error('select public.respond_friend_request(pg_temp.v(''req_g2_b4''), true)',
  'SLOTS_FULL', '4th accept with 3 slots used');

select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.expect_error('select public.respond_friend_request(pg_temp.v(''req_g2_b4''), false)',
  'NOT_FOUND', 'another boy responds to the request');

select pg_temp.act_as(pg_temp.u('b4'));
select public.respond_friend_request(pg_temp.v('req_g2_b4'), false);
select pg_temp.act_as(pg_temp.u('g2'));
do $$
begin
  if (select status from public.friend_requests where id = pg_temp.v('req_g2_b4')) is distinct from 'declined' then
    raise exception 'FAIL: decline did not set status declined';
  end if;
  if exists (select 1 from public.friendships) then
    raise exception 'FAIL: declined request created a friendship';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Discover feed
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g1'));
select pg_temp.expect_error('select public.send_friend_request(pg_temp.u(''b4''))', 'SLOTS_FULL', 'request to a boy with full slots');
select public.block_user(pg_temp.u('b5'));
select public.send_friend_request(pg_temp.u('b6'));
do $$
declare
  v_feed jsonb := public.discover_feed(null, null, false, 50);
begin
  if not v_feed @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('b1'))) then
    raise exception 'FAIL: live boy missing from the feed';
  end if;
  if v_feed @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('b2'))) then
    raise exception 'FAIL: waitlisted boy in the feed';
  end if;
  if v_feed @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('b3'))) then
    raise exception 'FAIL: boy without an approved voice intro in the feed';
  end if;
  if v_feed @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('b4'))) then
    raise exception 'FAIL: boy with 3 open slots used in the feed';
  end if;
  if v_feed @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('b5'))) then
    raise exception 'FAIL: blocked boy in the feed';
  end if;
  if v_feed @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('b6'))) then
    raise exception 'FAIL: boy with a pending request in the feed';
  end if;
  if (select e->'voice'->>'path' from jsonb_array_elements(v_feed) e where e->>'id' = pg_temp.u('b1')::text)
     is distinct from pg_temp.u('b1') || '/intro.m4a' then
    raise exception 'FAIL: feed card lacks the approved voice intro';
  end if;
end $$;
select pg_temp.expect_error('select public.discover_feed(null, null, true)', 'PREMIUM_REQUIRED', 'trusted filter without premium');

select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.expect_error('select public.discover_feed()', 'GIRLS_ONLY', 'boy opens discover');
reset role;

-- Each excluded boy was excluded for the stated reason.
do $$
begin
  if not (public.boy_is_live(pg_temp.u('b4')) and public.boy_open_slots_used(pg_temp.u('b4')) = 3) then
    raise exception 'FAIL: setup — Dev should be live with 3 slots used';
  end if;
  if not public.is_blocked_between(pg_temp.u('g1'), pg_temp.u('b5')) then
    raise exception 'FAIL: block_user did not create the block';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Questions and voice answers
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g3'));
select pg_temp.expect_error('select public.send_question(pg_temp.u(''b1''), ''What is your favourite trek?'')',
  'NOT_VERIFIED', 'unverified girl asks a question');

select pg_temp.act_as(pg_temp.u('g1'));
select pg_temp.expect_error('select public.send_question(pg_temp.u(''b1''), ''Text me on 98765 43210 ok?'')',
  'CONTACT_INFO', 'phone number in a question');
select pg_temp.expect_error('select public.send_question(pg_temp.u(''b1''), ''Are you on instagram?'')',
  'CONTACT_INFO', 'instagram in a question');
select pg_temp.keep('q1', (public.send_question(pg_temp.u('b1'), 'What is your favourite trek?')->>'id')::uuid);
select pg_temp.expect_error('select public.send_question(pg_temp.u(''b1''), ''And your favourite food?'')',
  'QUESTION_PENDING', 'second question to the same boy');
select pg_temp.expect_error('select public.send_question(pg_temp.u(''b7''), ''What is your favourite food?'')',
  'DAILY_QUESTION_LIMIT', 'second question on the free plan');

reset role;
select pg_temp.fake_upload('voice-replies', pg_temp.u('b1') || '/answer-1.m4a');
select pg_temp.fake_upload('voice-replies', pg_temp.u('b7') || '/answer-1.m4a');

select pg_temp.act_as(pg_temp.u('b7'));
select pg_temp.expect_error(
  'select public.answer_question(pg_temp.v(''q1''), pg_temp.u(''b7'') || ''/answer-1.m4a'', 15000)',
  'NOT_FOUND', 'another boy answers the question');

select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.expect_error(
  'select public.answer_question(pg_temp.v(''q1''), pg_temp.u(''b1'') || ''/missing.m4a'', 15000)',
  'MEDIA_NOT_UPLOADED', 'answer before upload');
select pg_temp.expect_error(
  'select public.answer_question(pg_temp.v(''q1''), pg_temp.u(''b7'') || ''/answer-1.m4a'', 15000)',
  'MEDIA_NOT_UPLOADED', 'answer pointing into another boy''s folder');
do $$
begin
  if not (public.boy_inbox()->'items') @> jsonb_build_array(jsonb_build_object('type', 'question', 'id', pg_temp.v('q1'))) then
    raise exception 'FAIL: question missing from boy_inbox';
  end if;
end $$;
select public.answer_question(pg_temp.v('q1'), pg_temp.u('b1') || '/answer-1.m4a', 15000);
select pg_temp.expect_error(
  'select public.answer_question(pg_temp.v(''q1''), pg_temp.u(''b1'') || ''/answer-1.m4a'', 15000)',
  'ALREADY_ANSWERED', 'answer twice');

select pg_temp.act_as(pg_temp.u('g1'));
do $$
declare
  v_path text := pg_temp.u('b1') || '/answer-1.m4a';
begin
  if (select status from public.questions where id = pg_temp.v('q1')) is distinct from 'answered' then
    raise exception 'FAIL: question not answered';
  end if;
  if not public.can_read_object('voice-replies', v_path) then
    raise exception 'FAIL: asking girl cannot read the voice answer';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'voice-replies' and name = v_path) then
    raise exception 'FAIL: storage RLS hides the voice answer from the asking girl';
  end if;
  if not (public.my_chats()->'answers') @> jsonb_build_array(jsonb_build_object('question_id', pg_temp.v('q1'))) then
    raise exception 'FAIL: answered question missing from my_chats answers';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('g2'));
do $$
declare
  v_path text := pg_temp.u('b1') || '/answer-1.m4a';
begin
  if public.can_read_object('voice-replies', v_path) then
    raise exception 'FAIL: another girl can read the voice answer';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'voice-replies' and name = v_path) then
    raise exception 'FAIL: another girl can list the voice answer';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Friend request daily limit and paid extra requests (Isha; the declined one counts)
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g2'));
select public.send_friend_request(pg_temp.u('b7'));
select public.send_friend_request(pg_temp.u('b8'));
select public.send_friend_request(pg_temp.u('b9'));
select public.send_friend_request(pg_temp.u('b10'));
select pg_temp.expect_error('select public.send_friend_request(pg_temp.u(''b11''))',
  'DAILY_REQUEST_LIMIT', '6th request on the free plan');
select pg_temp.expect_error('select public.send_friend_request(pg_temp.u(''b11''), true)',
  'NOT_ENOUGH_COINS', 'paid extra request with 0 coins');
reset role;
select public.grant_coins(pg_temp.u('g2'), 15, 'admin');

select pg_temp.act_as(pg_temp.u('g2'));
select pg_temp.keep('req_g2_b11', (public.send_friend_request(pg_temp.u('b11'), true)->>'id')::uuid);
do $$
begin
  if not exists (select 1 from public.coin_ledger
                  where user_id = pg_temp.u('g2') and delta = -10 and reason = 'extra_request'
                    and ref_id = pg_temp.v('req_g2_b11')) then
    raise exception 'FAIL: paid request did not write -10 extra_request';
  end if;
  if (select paid_with_coins from public.friend_requests where id = pg_temp.v('req_g2_b11')) is not true then
    raise exception 'FAIL: paid request not marked paid_with_coins';
  end if;
  if (public.my_wallet()->>'balance')::int <> 5 then
    raise exception 'FAIL: balance after paid request should be 5';
  end if;
  if (public.discover_status()->>'requests_today')::int <> 5 then
    raise exception 'FAIL: paid request counted towards the free daily limit';
  end if;
end $$;
select pg_temp.expect_error('select public.send_friend_request(pg_temp.u(''b12''), true)',
  'NOT_ENOUGH_COINS', 'paid extra request with 5 coins');

-- ---------------------------------------------------------------------------
-- 4 (cont). Naina and Rohit become friends
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g1'));
select pg_temp.keep('req_g1_b1', (public.send_friend_request(pg_temp.u('b1'))->>'id')::uuid);
do $$
begin
  if (select girl_dismissed from public.questions where id = pg_temp.v('q1')) is not true then
    raise exception 'FAIL: requesting a boy did not dismiss his answered question';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.keep('f1', (public.respond_friend_request(pg_temp.v('req_g1_b1'), true)->>'friendship_id')::uuid);
do $$
begin
  if (select level from public.friendships where id = pg_temp.v('f1') and status = 'active') is distinct from 1::smallint then
    raise exception 'FAIL: new friendship not active at Level 1';
  end if;
  if not exists (select 1 from public.messages where friendship_id = pg_temp.v('f1')
                    and kind = 'system' and sender_id is null and body = 'Naina started the chat') then
    raise exception 'FAIL: accept did not post the system message';
  end if;
end $$;
select pg_temp.expect_error('select public.respond_friend_request(pg_temp.v(''req_g1_b1''), true)',
  'ALREADY_ANSWERED', 'accept twice');

-- ---------------------------------------------------------------------------
-- 5. Messages at Level 1: non-participants, contact info, voice lock
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g2'));
select pg_temp.expect_error('select public.send_message(pg_temp.v(''f1''), ''hi there'')',
  'NOT_FOUND', 'non-participant sends a message');
select pg_temp.expect_error('select public.chat_state(pg_temp.v(''f1''))',
  'NOT_FOUND', 'non-participant opens the chat');

select pg_temp.act_as(pg_temp.u('g1'));
do $$
declare
  v_msg public.messages;
begin
  v_msg := public.send_message(pg_temp.v('f1'), 'my number is 98765 43210');
  if not v_msg.blocked or v_msg.body is not null then raise exception 'FAIL: phone number not blocked at Level 1'; end if;
  v_msg := public.send_message(pg_temp.v('f1'), 'add me @insta_handle');
  if not v_msg.blocked or v_msg.body is not null then raise exception 'FAIL: @handle not blocked at Level 1'; end if;
  v_msg := public.send_message(pg_temp.v('f1'), 'are you on instagram?');
  if not v_msg.blocked or v_msg.body is not null then raise exception 'FAIL: "instagram" not blocked at Level 1'; end if;
  v_msg := public.send_message(pg_temp.v('f1'), 'see https://example.org/me');
  if not v_msg.blocked or v_msg.body is not null then raise exception 'FAIL: link not blocked at Level 1'; end if;
  v_msg := public.send_message(pg_temp.v('f1'), 'Hello Rohit!');
  if v_msg.blocked or v_msg.body is distinct from 'Hello Rohit!' then raise exception 'FAIL: plain text was blocked'; end if;
  if (select count(*) from public.messages
       where friendship_id = pg_temp.v('f1') and kind = 'text' and blocked and body is null) <> 4 then
    raise exception 'FAIL: blocked messages not stored with blocked = true and body = null';
  end if;
  -- Blocked messages don't count; her plain one does (today, her side only).
  if (public.chat_state(pg_temp.v('f1'))->>'active_days')::int <> 0 then
    raise exception 'FAIL: one-sided day counted as active';
  end if;
end $$;

reset role;
select pg_temp.fake_upload('chat-voice', pg_temp.u('b1') || '/' || pg_temp.v('f1') || '/v1.m4a');
select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.expect_error(
  'select public.send_message(pg_temp.v(''f1''), null, pg_temp.u(''b1'') || ''/'' || pg_temp.v(''f1'') || ''/v1.m4a'', 5000)',
  'VOICE_LOCKED', 'voice note at Level 1');

-- ---------------------------------------------------------------------------
-- 6. Media before Level 3: paid unlock, notices, photo requests
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g1'));
do $$
declare
  v_photo text := pg_temp.u('b1') || '/p1.jpg';
begin
  if public.can_read_object('profile-media', v_photo) then
    raise exception 'FAIL: girl can read the boy''s photo before Level 3';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'profile-media' and name = v_photo) then
    raise exception 'FAIL: girl can list the boy''s photo before Level 3';
  end if;
  if (public.chat_state(pg_temp.v('f1'))->>'media_open')::boolean then
    raise exception 'FAIL: media_open before Level 3 / unlock';
  end if;
end $$;
select pg_temp.expect_error('select public.unlock_media(pg_temp.v(''f1''))', 'NOT_ENOUGH_COINS', 'unlock without coins');
reset role;
select public.grant_coins(pg_temp.u('g1'), 30, 'admin');

select pg_temp.act_as(pg_temp.u('g1'));
select public.unlock_media(pg_temp.v('f1'));
do $$
declare
  v_photo text := pg_temp.u('b1') || '/p1.jpg';
begin
  if not exists (select 1 from public.coin_ledger
                  where user_id = pg_temp.u('g1') and delta = -25 and reason = 'unlock_media') then
    raise exception 'FAIL: unlock did not write -25 unlock_media';
  end if;
  if (public.my_wallet()->>'balance')::int <> 5 then
    raise exception 'FAIL: balance after unlock should be 5';
  end if;
  if not public.can_read_object('profile-media', v_photo) then
    raise exception 'FAIL: unlock did not open the boy''s photo';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'profile-media' and name = v_photo) then
    raise exception 'FAIL: storage RLS still hides the unlocked photo';
  end if;
  if not (public.chat_state(pg_temp.v('f1'))->>'media_open')::boolean then
    raise exception 'FAIL: media_open false after unlock';
  end if;
  if exists (select 1 from public.messages where friendship_id = pg_temp.v('f1') and body like '%viewed your%') then
    raise exception 'FAIL: girl can see the notice meant for the boy';
  end if;
end $$;
select pg_temp.expect_error('select public.unlock_media(pg_temp.v(''f1''))', 'ALREADY_OPEN', 'second unlock');

select pg_temp.act_as(pg_temp.u('b1'));
do $$
begin
  if not exists (select 1 from public.messages
                  where friendship_id = pg_temp.v('f1') and kind = 'system' and visible_to = pg_temp.u('b1')
                    and body = 'Naina viewed your photos and video') then
    raise exception 'FAIL: boy did not get the "viewed your photos" notice';
  end if;
  if public.can_read_object('profile-media', pg_temp.u('g1') || '/p1.jpg') then
    raise exception 'FAIL: boy can read the girl''s photo at Level 1';
  end if;
  if not (public.chat_state(pg_temp.v('f1'))->>'partner_viewed_my_media')::boolean then
    raise exception 'FAIL: chat_state partner_viewed_my_media false';
  end if;
end $$;
select pg_temp.expect_error('select public.unlock_media(pg_temp.v(''f1''))', 'NEEDS_HER_YES', 'boy unlocks without her yes');
select pg_temp.keep('pr1', (public.request_photo(pg_temp.v('f1'))->'photo_request'->>'id')::uuid);
select pg_temp.expect_error('select public.request_photo(pg_temp.v(''f1''))', 'REQUEST_PENDING', 'photo request while one is pending');

select pg_temp.act_as(pg_temp.u('g1'));
select pg_temp.expect_error('select public.request_photo(pg_temp.v(''f1''))', 'NOT_FOUND', 'girl requests a photo');
select public.respond_photo_request(pg_temp.v('pr1'), 'declined');

select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.expect_error('select public.request_photo(pg_temp.v(''f1''))', 'COOLDOWN', 'photo request again after not now');
select pg_temp.expect_error('select public.unlock_media(pg_temp.v(''f1''))', 'NEEDS_HER_YES', 'boy unlocks after not now');
do $$
begin
  if not exists (select 1 from public.messages
                  where friendship_id = pg_temp.v('f1') and visible_to = pg_temp.u('b1') and body = 'Naina said not now') then
    raise exception 'FAIL: boy did not get the "not now" notice';
  end if;
end $$;

-- 8. Tags need Level 3; reveal needs Level 2.
select pg_temp.act_as(pg_temp.u('g1'));
select pg_temp.expect_error('select public.give_tags(pg_temp.v(''f1''), array[''respectful''])', 'LEVEL_TOO_LOW', 'tags below Level 3');
select pg_temp.expect_error('select public.reveal_photos(pg_temp.v(''f1''))', 'LEVEL_TOO_LOW', 'reveal at Level 1');

-- Question of the day: hidden until both answer; contact info refused.
select pg_temp.expect_error('select public.answer_qotd(pg_temp.v(''f1''), ''call 98765 43210'')', 'CONTACT_INFO', 'contact details in QOTD');
select public.answer_qotd(pg_temp.v('f1'), 'Chai with ginger');
select pg_temp.act_as(pg_temp.u('b1'));
do $$
declare
  v_state jsonb := public.chat_state(pg_temp.v('f1'));
begin
  if not (v_state->'qotd'->>'partner_answered')::boolean or v_state->'qotd'->>'theirs' is not null then
    raise exception 'FAIL: QOTD answer shown before answering';
  end if;
  v_state := public.answer_qotd(pg_temp.v('f1'), 'Coffee, black');
  if v_state->'qotd'->>'theirs' is distinct from 'Chai with ginger' then
    raise exception 'FAIL: QOTD answer hidden after both answered';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5 (cont). Three active days -> Level 2; voice; reveal by both -> Level 3
-- ---------------------------------------------------------------------------
reset role;
insert into public.friendship_days (friendship_id, day, girl_sent, boy_sent)
values (pg_temp.v('f1'), public.choosy_today() - 1, true, true),
       (pg_temp.v('f1'), public.choosy_today() - 2, true, true);

select pg_temp.act_as(pg_temp.u('b1'));
select public.send_message(pg_temp.v('f1'), 'Hey Naina!');
do $$
begin
  if (select level from public.friendships where id = pg_temp.v('f1')) is distinct from 2::smallint
     or (select active_days from public.friendships where id = pg_temp.v('f1')) is distinct from 3 then
    raise exception 'FAIL: three active days did not reach Level 2';
  end if;
  if not exists (select 1 from public.messages
                  where friendship_id = pg_temp.v('f1') and kind = 'system' and visible_to is null
                    and body = 'Level 2 unlocked: Acquaintance') then
    raise exception 'FAIL: no "Level 2 unlocked" system message';
  end if;
end $$;
do $$
declare
  v_msg public.messages;
begin
  v_msg := public.send_message(pg_temp.v('f1'), null, pg_temp.u('b1') || '/' || pg_temp.v('f1') || '/v1.m4a', 5000);
  if v_msg.kind <> 'voice' or v_msg.voice_path is null then
    raise exception 'FAIL: voice note at Level 2 not stored';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('g1'));
do $$
begin
  if not public.can_read_object('chat-voice', pg_temp.u('b1') || '/' || pg_temp.v('f1') || '/v1.m4a') then
    raise exception 'FAIL: partner cannot play the voice note';
  end if;
end $$;
select pg_temp.act_as(pg_temp.u('g2'));
do $$
begin
  if public.can_read_object('chat-voice', pg_temp.u('b1') || '/' || pg_temp.v('f1') || '/v1.m4a') then
    raise exception 'FAIL: third user can play the voice note';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('g1'));
select public.reveal_photos(pg_temp.v('f1'));
do $$
begin
  if (select level from public.friendships where id = pg_temp.v('f1')) is distinct from 2::smallint then
    raise exception 'FAIL: one reveal changed the level';
  end if;
end $$;
select pg_temp.act_as(pg_temp.u('b1'));
select public.reveal_photos(pg_temp.v('f1'));
do $$
begin
  if (select level from public.friendships where id = pg_temp.v('f1')) is distinct from 3::smallint then
    raise exception 'FAIL: reveal by both did not reach Level 3';
  end if;
  if not exists (select 1 from public.messages
                  where friendship_id = pg_temp.v('f1') and kind = 'system' and body = 'Level 3 unlocked: Friend') then
    raise exception 'FAIL: no "Level 3 unlocked" system message';
  end if;
  if not public.can_read_object('profile-media', pg_temp.u('g1') || '/p1.jpg') then
    raise exception 'FAIL: Level 3 did not open the girl''s photo to the boy';
  end if;
  if (public.boy_inbox()->>'slots_used')::int <> 0 then
    raise exception 'FAIL: a Level 3 friendship still uses an open slot';
  end if;
end $$;
select pg_temp.expect_error('select public.request_photo(pg_temp.v(''f1''))', 'ALREADY_OPEN', 'photo request at Level 3');
select pg_temp.expect_error('select public.give_tags(pg_temp.v(''f1''), array[''funny''])', 'NOT_FOUND', 'boy gives tags');

-- ---------------------------------------------------------------------------
-- 8. Tags at Level 3
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g1'));
select public.give_tags(pg_temp.v('f1'), array['respectful', 'listener']);
do $$
declare
  v_tags jsonb := public.chat_state(pg_temp.v('f1'))->'partner'->'girl_tags';
begin
  if not (v_tags ? 'Respectful' and v_tags ? 'Good listener') then
    raise exception 'FAIL: tags missing from the boy''s card in chat_state';
  end if;
end $$;
reset role;
do $$
begin
  if not (public.boy_card(pg_temp.u('b1'))->'girl_tags' ? 'Respectful') then
    raise exception 'FAIL: boy_card does not show the tag label';
  end if;
  if (public.boy_card(pg_temp.u('b1'))->>'trusted')::boolean then
    raise exception 'FAIL: one girl''s tags made him trusted';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 7. RLS isolation: Isha sees nothing of Naina and Rohit; no direct writes
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g2'));
do $$
begin
  if exists (select 1 from public.messages where friendship_id = pg_temp.v('f1')) then
    raise exception 'FAIL: third user reads the pair''s messages';
  end if;
  if exists (select 1 from public.friendships where id = pg_temp.v('f1')) then
    raise exception 'FAIL: third user reads the pair''s friendship';
  end if;
  if exists (select 1 from public.questions where id = pg_temp.v('q1')) then
    raise exception 'FAIL: third user reads the pair''s question';
  end if;
  if exists (select 1 from public.friend_requests where girl_id = pg_temp.u('g1') or boy_id = pg_temp.u('b1')) then
    raise exception 'FAIL: third user reads the pair''s friend requests';
  end if;
  if exists (select 1 from public.photo_requests) or exists (select 1 from public.profile_tags) then
    raise exception 'FAIL: third user reads photo requests / tags';
  end if;
  if exists (select 1 from public.coin_ledger where user_id <> pg_temp.u('g2')) then
    raise exception 'FAIL: user reads another user''s coin ledger';
  end if;
  if exists (select 1 from public.blocks) or exists (select 1 from public.reports) then
    raise exception 'FAIL: user reads others'' blocks / reports';
  end if;
  if (select count(*) from public.profiles) <> 1 then
    raise exception 'FAIL: user can read other profiles';
  end if;
end $$;
select pg_temp.expect_error('select * from public.friendship_days', '42501', 'user reads friendship_days');
select pg_temp.expect_error('select * from public.media_unlocks', '42501', 'user reads media_unlocks');
select pg_temp.expect_error(
  'insert into public.messages (friendship_id, sender_id, kind, body) values (pg_temp.v(''f1''), pg_temp.u(''g2''), ''text'', ''hi'')',
  '42501', 'third user inserts a message');
select pg_temp.expect_error(
  'insert into public.friendships (girl_id, boy_id) values (pg_temp.u(''g2''), pg_temp.u(''b1''))',
  '42501', 'user inserts a friendship');

select pg_temp.act_as(pg_temp.u('g1'));
select pg_temp.expect_error(
  'insert into public.messages (friendship_id, sender_id, kind, body) values (pg_temp.v(''f1''), pg_temp.u(''g1''), ''text'', ''hi'')',
  '42501', 'participant inserts a message directly');
select pg_temp.expect_error('update public.friendships set level = 5', '42501', 'user raises the level');
select pg_temp.expect_error(
  'insert into public.coin_ledger (user_id, delta, reason) values (pg_temp.u(''g1''), 1000, ''admin'')',
  '42501', 'user mints coins');
select pg_temp.expect_error('select public.grant_coins(pg_temp.u(''g1''), 1000, ''admin'')', '42501', 'user calls grant_coins');
select pg_temp.expect_error('select public.refresh_friendship(pg_temp.v(''f1''))', '42501', 'user calls refresh_friendship');
select pg_temp.expect_error('update public.profiles set is_admin = true', '42501', 'user makes herself admin');
select pg_temp.expect_error('update public.profiles set hidden_for_review = true', '42501', 'user edits hidden_for_review');

-- ---------------------------------------------------------------------------
-- 9. Reports: freeze + hide; report with block ends the chat
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g2'));
do $$
begin
  if not public.discover_feed(null, null, false, 50) @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('b1'))) then
    raise exception 'FAIL: boy should be back in feeds once his friendship passed Level 2';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('g1'));
select public.report_user(pg_temp.v('f1'), 'contact', 'Asked for my number', false);
select pg_temp.keep('report_f1', (select id from public.reports where friendship_id = pg_temp.v('f1')));
do $$
begin
  if (select status from public.friendships where id = pg_temp.v('f1')) is distinct from 'frozen' then
    raise exception 'FAIL: report did not freeze the friendship';
  end if;
end $$;
select pg_temp.expect_error('select public.send_message(pg_temp.v(''f1''), ''are you there?'')', 'CHAT_CLOSED', 'girl messages a frozen chat');

select pg_temp.act_as(pg_temp.u('b1'));
select pg_temp.expect_error('select public.send_message(pg_temp.v(''f1''), ''hello?'')', 'CHAT_CLOSED', 'boy messages a frozen chat');
do $$
begin
  if exists (select 1 from public.reports) then
    raise exception 'FAIL: reported user can read the report';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('g2'));
do $$
begin
  if public.discover_feed(null, null, false, 50) @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('b1'))) then
    raise exception 'FAIL: reported boy still in discover_feed';
  end if;
end $$;
select pg_temp.expect_error('select public.send_friend_request(pg_temp.u(''b1''))', 'NOT_AVAILABLE', 'request to a boy under review');
reset role;
do $$
begin
  if (select hidden_for_review from public.profiles where id = pg_temp.u('b1')) is not true then
    raise exception 'FAIL: report did not set hidden_for_review';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('g5'));
select pg_temp.keep('f_g5_b4', (select id from public.friendships where boy_id = pg_temp.u('b4')));
select public.report_user(pg_temp.v('f_g5_b4'), 'abuse', null, true);
select pg_temp.keep('report_b4', (select id from public.reports where reporter_id = pg_temp.u('g5')));
do $$
begin
  if (select status from public.friendships where id = pg_temp.v('f_g5_b4')) is distinct from 'ended' then
    raise exception 'FAIL: report with block did not end the friendship';
  end if;
  if not exists (select 1 from public.blocks where blocker_id = pg_temp.u('g5') and blocked_id = pg_temp.u('b4')) then
    raise exception 'FAIL: report with block did not create a blocks row';
  end if;
  if not public.my_blocks() @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('b4'))) then
    raise exception 'FAIL: blocked boy missing from my_blocks';
  end if;
  if not exists (select 1 from public.reports where id = pg_temp.v('report_b4') and also_block and reason = 'abuse') then
    raise exception 'FAIL: report row missing also_block';
  end if;
end $$;
select pg_temp.expect_error('select public.send_message(pg_temp.v(''f_g5_b4''), ''hello'')', 'CHAT_CLOSED', 'message after report and block');

-- The blocked boy reports the ended chat back. It must stay ended (and stay out of her chat list).
select pg_temp.act_as(pg_temp.u('b4'));
select public.report_user(pg_temp.v('f_g5_b4'), 'other', 'She blocked me', false);
select pg_temp.keep('report_by_b4', (select id from public.reports where reporter_id = pg_temp.u('b4')));
-- Fixed in *_harden_social: a report never revives an ended chat.
do $$
begin
  if (select status from public.friendships where id = pg_temp.v('f_g5_b4')) is distinct from 'ended' then
    raise exception 'FAIL: the blocked party''s report reopened an ended chat';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 10. Coins and plans
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u('g6'));
do $$
declare
  v_wallet jsonb := public.test_buy_coins('c110');
begin
  if (v_wallet->>'balance')::int <> 110 then
    raise exception 'FAIL: c110 pack did not add 110 coins';
  end if;
  if not exists (select 1 from public.coin_ledger where user_id = pg_temp.u('g6') and delta = 110 and reason = 'purchase') then
    raise exception 'FAIL: purchase not in the ledger';
  end if;
end $$;
select pg_temp.expect_error('select public.test_buy_coins(''c999'')', 'UNKNOWN_PACK', 'unknown coin pack');

select pg_temp.act_as(pg_temp.u('g1'));
do $$
declare
  v_before integer := (public.my_wallet()->>'balance')::int;
  v_wallet jsonb;
begin
  if (public.discover_status()->>'questions_per_day')::int <> 1 then
    raise exception 'FAIL: free question limit should be 1';
  end if;
  v_wallet := public.test_subscribe('premium');
  if (v_wallet->>'balance')::int <> v_before + 50 or v_wallet->>'premium_until' is null then
    raise exception 'FAIL: premium did not add 50 coins / premium_until';
  end if;
  if not exists (select 1 from public.coin_ledger where user_id = pg_temp.u('g1') and delta = 50 and reason = 'premium_monthly') then
    raise exception 'FAIL: premium coins not in the ledger';
  end if;
  if (public.discover_status()->>'questions_per_day')::int <> 5
     or (public.discover_status()->>'requests_per_day')::int <> 10 then
    raise exception 'FAIL: premium limits not raised';
  end if;
  -- Second question today now goes through, and the trusted filter is allowed.
  perform public.send_question(pg_temp.u('b7'), 'What is your favourite food?');
  perform public.discover_feed(null, null, true, 50);
end $$;
select pg_temp.expect_error('select public.test_subscribe(''plus'')', 'PLAN_NOT_FOR_ROLE', 'girl buys Plus');
select pg_temp.expect_error('select public.buy_boost()', 'BOOST_NOT_AVAILABLE', 'girl buys a boost');

select pg_temp.act_as(pg_temp.u('b7'));
select pg_temp.expect_error('select public.test_subscribe(''premium'')', 'PLAN_NOT_FOR_ROLE', 'boy buys Premium');
select pg_temp.expect_error('select public.buy_boost()', 'NOT_ENOUGH_COINS', 'boost without coins');
reset role;
select public.grant_coins(pg_temp.u('b7'), 50, 'admin');
select pg_temp.act_as(pg_temp.u('b7'));
do $$
declare
  v_wallet jsonb := public.buy_boost();
begin
  if (v_wallet->>'balance')::int <> 10 or v_wallet->>'boost_until' is null then
    raise exception 'FAIL: boost did not cost 40 / set boost_until';
  end if;
  if not exists (select 1 from public.coin_ledger where user_id = pg_temp.u('b7') and delta = -40 and reason = 'boost') then
    raise exception 'FAIL: boost not in the ledger';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('b2'));
select pg_temp.expect_error('select public.buy_boost()', 'BOOST_NOT_AVAILABLE', 'waitlisted boy buys a boost');

select pg_temp.act_as(pg_temp.u('g3'));
do $$
declare
  v_feed jsonb := public.discover_feed(null, null, false, 50);
begin
  if not v_feed @> jsonb_build_array(jsonb_build_object('id', pg_temp.u('b7'), 'boosted', true)) then
    raise exception 'FAIL: boosted boy not marked boosted in the feed';
  end if;
  if exists (select 1 from jsonb_array_elements(v_feed) with ordinality a(card, i)
               join jsonb_array_elements(v_feed) with ordinality b(card, j) on a.i < b.j
              where not (a.card->>'boosted')::boolean and (b.card->>'boosted')::boolean) then
    raise exception 'FAIL: boosted boys are not first in the feed';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 11. Admin
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.fake_upload('verification', pg_temp.u('g3') || '/selfie.jpg');
select pg_temp.fake_upload('verification', pg_temp.u('g3') || '/video-selfie.mp4');
insert into public.verification_submissions (user_id, selfie_path, video_selfie_path)
values (pg_temp.u('g3'), pg_temp.u('g3') || '/selfie.jpg', pg_temp.u('g3') || '/video-selfie.mp4');

select pg_temp.act_as(pg_temp.u('g1'));
select pg_temp.expect_error('select public.admin_queue()', 'ADMINS_ONLY', 'user opens admin_queue');
select pg_temp.expect_error('select public.admin_reports()', 'ADMINS_ONLY', 'user opens admin_reports');
select pg_temp.expect_error('select public.admin_review(pg_temp.u(''g3''), true)', 'ADMINS_ONLY', 'user runs admin_review');
select pg_temp.expect_error('select public.admin_waitlist()', 'ADMINS_ONLY', 'user opens admin_waitlist');
select pg_temp.expect_error('select public.admin_admit_city(''Faridabad'')', 'ADMINS_ONLY', 'user runs admin_admit_city');
select pg_temp.expect_error('select public.admin_resolve_report(pg_temp.v(''report_f1''), ''dismiss'')', 'ADMINS_ONLY', 'user resolves a report');
select pg_temp.expect_error('select public.apply_review(pg_temp.u(''g3''), true, true, null)', '42501', 'user calls apply_review');
select pg_temp.expect_error('select public.admit_waitlisted(''Faridabad'')', '42501', 'user calls admit_waitlisted');
do $$
begin
  if public.can_read_object('verification', pg_temp.u('g3') || '/selfie.jpg') then
    raise exception 'FAIL: user can read someone''s verification selfie';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('admin'));
do $$
declare
  v_queue jsonb := public.admin_queue();
  v_reports jsonb := public.admin_reports();
begin
  if not v_queue @> jsonb_build_array(jsonb_build_object('user_id', pg_temp.u('g3'), 'selfie_path', pg_temp.u('g3') || '/selfie.jpg')) then
    raise exception 'FAIL: pending girl missing from admin_queue';
  end if;
  if not v_reports @> jsonb_build_array(jsonb_build_object('id', pg_temp.v('report_f1'), 'reason', 'contact')) then
    raise exception 'FAIL: report missing from admin_reports';
  end if;
  if not v_reports @> jsonb_build_array(jsonb_build_object('id', pg_temp.v('report_b4'), 'also_block', true)) then
    raise exception 'FAIL: report with block missing from admin_reports';
  end if;
  if coalesce((select jsonb_array_length(r->'recent_messages') from jsonb_array_elements(v_reports) r
                where r->>'id' = pg_temp.v('report_f1')::text), 0) = 0 then
    raise exception 'FAIL: admin_reports lacks the reported chat';
  end if;
  if not public.can_read_object('verification', pg_temp.u('g3') || '/selfie.jpg') then
    raise exception 'FAIL: admin cannot read verification media';
  end if;
end $$;
select public.admin_review(pg_temp.u('g3'), true);
select public.admin_resolve_report(pg_temp.v('report_f1'), 'dismiss', 'Checked the chat');
select public.admin_resolve_report(pg_temp.v('report_by_b4'), 'dismiss', 'No issue');
-- Fixed in *_harden_social: a dismissed report never reopens a blocked pair's chat.
select pg_temp.act_as(pg_temp.u('b4'));
select pg_temp.expect_error('select public.send_message(pg_temp.v(''f_g5_b4''), ''hi again'')',
  'CHAT_CLOSED', 'blocked boy messages after a dismissed report');
select pg_temp.act_as(pg_temp.u('admin'));

reset role;
do $$
begin
  if (select verification_status from public.profiles where id = pg_temp.u('g3')) is distinct from 'approved'
     or (select status from public.verification_submissions where user_id = pg_temp.u('g3')) is distinct from 'approved' then
    raise exception 'FAIL: admin_review did not approve';
  end if;
  if (select count(*) from public.coin_ledger where user_id = pg_temp.u('g3') and reason = 'welcome') <> 1
     or (select sum(delta) from public.coin_ledger where user_id = pg_temp.u('g3') and reason = 'welcome') <> 30 then
    raise exception 'FAIL: approval did not grant 30 welcome coins';
  end if;
  -- Approving runs the waitlist for her city (Faridabad has room): the waitlisted boy got in.
  if (select waitlist_status from public.profiles where id = pg_temp.u('b2')) is distinct from 'admitted'
     or (select admitted_at from public.profiles where id = pg_temp.u('b2')) is null then
    raise exception 'FAIL: admin_review did not admit from the waitlist';
  end if;
  -- Dismissing the report reopens the chat and un-hides the boy.
  if (select status from public.friendships where id = pg_temp.v('f1')) is distinct from 'active'
     or (select hidden_for_review from public.profiles where id = pg_temp.u('b1')) then
    raise exception 'FAIL: dismissing the report did not reopen the chat / un-hide the boy';
  end if;
end $$;

-- Welcome coins once, even when approved again.
select public.apply_review(pg_temp.u('g3'), true, false, null);
do $$
begin
  if (select count(*) from public.coin_ledger where user_id = pg_temp.u('g3') and reason = 'welcome') <> 1
     or (select sum(delta) from public.coin_ledger where user_id = pg_temp.u('g3') and reason = 'welcome') <> 30 then
    raise exception 'FAIL: second approval granted welcome coins again';
  end if;
end $$;

-- Waitlist: 1 verified girl, 1 admitted boy -> room for 2; oldest verified waiting boys first.
do $$
declare
  v_n integer := public.admit_waitlisted('Ghaziabad');
begin
  if v_n <> 2 then
    raise exception 'FAIL: admit_waitlisted admitted % boys, expected 2', v_n;
  end if;
  if (select waitlist_status from public.profiles where id = pg_temp.u('bw1')) is distinct from 'admitted'
     or (select waitlist_status from public.profiles where id = pg_temp.u('bw2')) is distinct from 'admitted'
     or (select admitted_at from public.profiles where id = pg_temp.u('bw1')) is null then
    raise exception 'FAIL: oldest waiting boys not admitted';
  end if;
  if (select waitlist_status from public.profiles where id = pg_temp.u('bw3')) is distinct from 'waiting' then
    raise exception 'FAIL: admit_waitlisted admitted past the 3-per-girl room';
  end if;
  if (select waitlist_status from public.profiles where id = pg_temp.u('bwp')) is distinct from 'waiting' then
    raise exception 'FAIL: admit_waitlisted admitted an unverified boy';
  end if;
  if public.admit_waitlisted('Ghaziabad') <> 0 then
    raise exception 'FAIL: admit_waitlisted admitted with no room left';
  end if;
end $$;

select pg_temp.act_as(pg_temp.u('admin'));
do $$
begin
  if not public.admin_waitlist() @> jsonb_build_array(jsonb_build_object(
           'city', 'Ghaziabad', 'verified_girls', 1, 'admitted_boys', 3, 'waiting_boys', 2, 'room', 0)) then
    raise exception 'FAIL: admin_waitlist Ghaziabad numbers wrong';
  end if;
  if public.admin_admit_city('Ghaziabad') <> 0 then
    raise exception 'FAIL: admin_admit_city admitted with no room left';
  end if;
end $$;

-- The SQL editor (no JWT) counts as an admin.
reset role;
select set_config('request.jwt.claims', '', true);
do $$
begin
  perform public.admin_waitlist();
end $$;

-- ---------------------------------------------------------------------------
-- 12. anon and function privileges
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')) then
    raise exception 'FAIL: anon can execute a public function';
  end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public'
                and p.proname in ('spend_coins', 'grant_coins', 'coin_balance', 'has_plan', 'is_boosted',
                                  'refresh_friendship', 'note_level_change', 'boy_card', 'girl_card', 'girl_limits',
                                  'is_blocked_between', 'boy_is_live', 'boy_open_slots_used', 'has_contact_info',
                                  'require_admin', 'apply_review', 'admit_waitlisted', 'admin_review_user',
                                  'storage_object_exists')
                and has_function_privilege('authenticated', p.oid, 'execute')) then
    raise exception 'FAIL: an internal helper is executable by authenticated';
  end if;
end $$;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select pg_temp.expect_error('select public.discover_feed()', '42501', 'anon calls discover_feed');
select pg_temp.expect_error('select public.my_chats()', '42501', 'anon calls my_chats');
select pg_temp.expect_error('select public.can_read_object(''profile-blur'', ''x/y.jpg'')', '42501', 'anon calls can_read_object');
select pg_temp.expect_error('select * from public.messages', '42501', 'anon reads messages');
select pg_temp.expect_error('select * from public.friendships', '42501', 'anon reads friendships');
select pg_temp.expect_error('select * from public.coin_ledger', '42501', 'anon reads coin_ledger');
reset role;

do $$ begin raise notice 'ALL SOCIAL CHECKS PASSED'; end $$;
select 'ALL SOCIAL CHECKS PASSED' as result;

rollback;
