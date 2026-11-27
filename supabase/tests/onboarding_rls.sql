-- RLS / RPC checks for Module 2b onboarding (migration *_onboarding).
-- Run the whole file against the linked database. Everything is rolled back.
-- Any failed check raises an exception; success ends with
-- 'ALL ONBOARDING CHECKS PASSED'.

begin;

-- Fake users: G (girl), B (boy), B2 (boy, waitlist order). Profiles come from handle_new_user.
insert into auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-4000-b000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'onb-test-g@example.com', '{}', '{}', now(), now()),
  ('00000000-0000-4000-b000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'onb-test-b@example.com', '{}', '{}', now(), now()),
  ('00000000-0000-4000-b000-00000000000c', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'onb-test-b2@example.com', '{}', '{}', now(), now());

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

grant execute on function pg_temp.act_as(uuid) to authenticated, anon;
grant execute on function pg_temp.expect_error(text, text, text) to authenticated, anon;

-- Roles.
select pg_temp.act_as('00000000-0000-4000-b000-00000000000a');
select public.set_my_role('girl');
select pg_temp.act_as('00000000-0000-4000-b000-00000000000b');
select public.set_my_role('boy');
select pg_temp.act_as('00000000-0000-4000-b000-00000000000c');
select public.set_my_role('boy');
reset role;

-- ---------------------------------------------------------------------------
-- Buckets exist and are private.
-- ---------------------------------------------------------------------------
do $$
begin
  if (select count(*) from storage.buckets where id in ('verification', 'profile-media', 'voice-intros') and not public) <> 3 then
    raise exception 'FAIL: media buckets missing or public';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Girl: verification
-- ---------------------------------------------------------------------------
select pg_temp.act_as('00000000-0000-4000-b000-00000000000a');
select pg_temp.expect_error('select public.submit_verification()', 'SELFIE_MISSING', 'verify without selfie');
select pg_temp.expect_error(
  'select public.save_profile(''Naina'', ''2000-01-01'', ''Hauz Khas'', ''Delhi'', array[''trip''])',
  'STEP_NOT_READY', 'profile before verification');
reset role;
select pg_temp.fake_upload('verification', '00000000-0000-4000-b000-00000000000a/selfie.jpg');

select pg_temp.act_as('00000000-0000-4000-b000-00000000000a');
select pg_temp.expect_error('select public.submit_verification()', 'VIDEO_SELFIE_MISSING', 'girl verify without video');
reset role;
select pg_temp.fake_upload('verification', '00000000-0000-4000-b000-00000000000a/video-selfie.mp4');

select pg_temp.act_as('00000000-0000-4000-b000-00000000000a');
select public.submit_verification();
do $$
begin
  if (select onboarding_step from public.profiles where id = '00000000-0000-4000-b000-00000000000a') <> 'profile'
     or (select verification_status from public.profiles where id = '00000000-0000-4000-b000-00000000000a') <> 'pending' then
    raise exception 'FAIL: submit_verification did not move the girl to profile/pending';
  end if;
end $$;

-- Users can't read verification submissions at all.
select pg_temp.expect_error('select * from public.verification_submissions', '42501', 'user reads verification_submissions');

-- ---------------------------------------------------------------------------
-- Girl: profile media and profile
-- ---------------------------------------------------------------------------
select pg_temp.expect_error(
  'insert into public.profile_media (user_id, kind, storage_path) values (''00000000-0000-4000-b000-00000000000a'', ''photo'', ''00000000-0000-4000-b000-00000000000a/p1.jpg'')',
  'MEDIA_NOT_UPLOADED', 'photo row without upload');
select pg_temp.expect_error(
  'select public.save_profile(''Naina'', ''2000-01-01'', ''Hauz Khas'', ''Delhi'', array[''trip''])',
  'PHOTOS_REQUIRED', 'girl profile without photos');
reset role;
select pg_temp.fake_upload('profile-media', '00000000-0000-4000-b000-00000000000a/p1.jpg');
select pg_temp.fake_upload('profile-media', '00000000-0000-4000-b000-00000000000b/p1.jpg');

select pg_temp.act_as('00000000-0000-4000-b000-00000000000a');
-- Someone else's user_id is refused by RLS.
select pg_temp.expect_error(
  'insert into public.profile_media (user_id, kind, storage_path) values (''00000000-0000-4000-b000-00000000000b'', ''photo'', ''00000000-0000-4000-b000-00000000000b/p1.jpg'')',
  '42501', 'photo row for another user');
-- Own user_id but another user's folder is refused by the path check.
select pg_temp.expect_error(
  'insert into public.profile_media (user_id, kind, storage_path) values (''00000000-0000-4000-b000-00000000000a'', ''photo'', ''00000000-0000-4000-b000-00000000000b/p1.jpg'')',
  '23514', 'photo row pointing into another folder');
insert into public.profile_media (user_id, kind, storage_path)
values ('00000000-0000-4000-b000-00000000000a', 'photo', '00000000-0000-4000-b000-00000000000a/p1.jpg');

select pg_temp.expect_error(
  'select public.save_profile(''Naina'', ''2015-01-01'', ''Hauz Khas'', ''Delhi'', array[''trip''])',
  'UNDERAGE', 'under 18');
select pg_temp.expect_error(
  'select public.save_profile(''Naina'', ''2000-01-01'', ''Hauz Khas'', ''Mumbai'', array[''trip''])',
  '23514', 'city outside the pilot');
select pg_temp.expect_error(
  'select public.save_profile(''Naina'', ''2000-01-01'', ''Hauz Khas'', ''Delhi'', array[''trek''])',
  '23514', 'boy tag on a girl');
select pg_temp.expect_error(
  'select public.save_profile(''Naina'', ''2000-01-01'', ''Hauz Khas'', ''Delhi'', array[]::text[])',
  'TAGS_REQUIRED', 'no tags');
select public.save_profile('Naina', '2000-01-01', 'Hauz Khas', 'Delhi', array['trip', 'gym']);
do $$
begin
  if (select onboarding_step from public.profiles where id = '00000000-0000-4000-b000-00000000000a') <> 'done'
     or (select onboarded_at from public.profiles where id = '00000000-0000-4000-b000-00000000000a') is null then
    raise exception 'FAIL: girl not done after save_profile';
  end if;
end $$;

-- Girls can't add intros.
select pg_temp.expect_error('select public.submit_voice_intro(''x/y.m4a'', ''Hello there'', 5000)', 'BOYS_ONLY', 'girl voice intro');

-- Notifications flag.
select public.mark_notifications_prompted();
do $$
begin
  if not (select notifications_prompted from public.profiles where id = '00000000-0000-4000-b000-00000000000a') then
    raise exception 'FAIL: notifications_prompted not set';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Boy: full flow
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.fake_upload('verification', '00000000-0000-4000-b000-00000000000b/selfie.jpg');
select pg_temp.fake_upload('profile-media', '00000000-0000-4000-b000-00000000000b/p2.jpg');
select pg_temp.fake_upload('profile-media', '00000000-0000-4000-b000-00000000000b/p3.jpg');
select pg_temp.fake_upload('voice-intros', '00000000-0000-4000-b000-00000000000b/intro.m4a');
select pg_temp.fake_upload('profile-media', '00000000-0000-4000-b000-00000000000b/intro.mp4');

select pg_temp.act_as('00000000-0000-4000-b000-00000000000b');
select public.submit_verification();  -- boys need only the selfie
select pg_temp.expect_error(
  'select public.submit_voice_intro(''00000000-0000-4000-b000-00000000000b/intro.m4a'', ''What do your friends remember you for?'', 12000)',
  'STEP_NOT_READY', 'voice before profile');
insert into public.profile_media (user_id, kind, storage_path)
values ('00000000-0000-4000-b000-00000000000b', 'photo', '00000000-0000-4000-b000-00000000000b/p1.jpg'),
       ('00000000-0000-4000-b000-00000000000b', 'photo', '00000000-0000-4000-b000-00000000000b/p2.jpg');
select pg_temp.expect_error(
  'select public.save_profile(''Rohit'', ''2001-08-09'', ''Sector 29'', ''Gurugram'', array[''trek''])',
  'PHOTOS_REQUIRED', 'boy with 2 photos');
insert into public.profile_media (user_id, kind, storage_path)
values ('00000000-0000-4000-b000-00000000000b', 'photo', '00000000-0000-4000-b000-00000000000b/p3.jpg');
select public.save_profile('Rohit', '2001-08-09', 'Sector 29', 'Gurugram', array['trek', 'gym'], false);
do $$
begin
  if (select onboarding_step from public.profiles where id = '00000000-0000-4000-b000-00000000000b') <> 'voice'
     or (select allow_paid_unlock from public.profiles where id = '00000000-0000-4000-b000-00000000000b') then
    raise exception 'FAIL: boy not at voice step, or paid unlock not saved';
  end if;
end $$;
select pg_temp.expect_error(
  'select public.submit_voice_intro(''00000000-0000-4000-b000-00000000000b/missing.m4a'', ''What do your friends remember you for?'', 12000)',
  'MEDIA_NOT_UPLOADED', 'voice without upload');
select pg_temp.expect_error(
  'select public.submit_voice_intro(''00000000-0000-4000-b000-00000000000b/intro.m4a'', ''What do your friends remember you for?'', 1000)',
  '23514', 'voice too short');
select public.submit_voice_intro('00000000-0000-4000-b000-00000000000b/intro.m4a', 'What do your friends remember you for?', 12000);
select public.submit_video_intro('00000000-0000-4000-b000-00000000000b/intro.mp4', 14000);
do $$
begin
  if (select onboarding_step from public.profiles where id = '00000000-0000-4000-b000-00000000000b') <> 'done'
     or (select waitlist_status from public.profiles where id = '00000000-0000-4000-b000-00000000000b') <> 'waiting' then
    raise exception 'FAIL: boy not done / waiting after video intro';
  end if;
  if public.my_waitlist_position() <> 1 then
    raise exception 'FAIL: first boy in Gurugram should be #1';
  end if;
end $$;

-- Users can't write intros or review status directly.
select pg_temp.expect_error('update public.voice_intros set status = ''approved''', '42501', 'boy approves own voice intro');
select pg_temp.expect_error('update public.profiles set waitlist_status = ''admitted''', '42501', 'boy admits himself');
select pg_temp.expect_error('update public.profiles set verification_status = ''approved''', '42501', 'boy verifies himself');
select pg_temp.expect_error('update public.profiles set onboarding_step = ''done''', '42501', 'boy skips onboarding');
select pg_temp.expect_error('select public.admin_review_user(''onb-test-b@example.com'')', '42501', 'user runs admin review');

-- Second boy in the same city queues behind the first.
reset role;
update public.profiles
   set city = 'Gurugram', onboarding_step = 'done', onboarded_at = now() + interval '1 minute'
 where id = '00000000-0000-4000-b000-00000000000c';
select pg_temp.act_as('00000000-0000-4000-b000-00000000000c');
do $$
begin
  if public.my_waitlist_position() <> 2 then raise exception 'FAIL: second boy should be #2'; end if;
end $$;

-- ---------------------------------------------------------------------------
-- Isolation: B2 sees none of B's rows.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from public.profile_media) or exists (select 1 from public.voice_intros)
     or exists (select 1 from public.video_intros) then
    raise exception 'FAIL: user can read another user''s media rows';
  end if;
  if (select count(*) from public.profiles) <> 1 then
    raise exception 'FAIL: user can read other profiles';
  end if;
end $$;

-- Storage RLS: no writing into someone else's folder, no reading it.
select pg_temp.expect_error(
  'insert into storage.objects (bucket_id, name) values (''profile-media'', ''00000000-0000-4000-b000-00000000000b/evil.jpg'')',
  '42501', 'upload into another user''s folder');
do $$
begin
  if exists (select 1 from storage.objects where name like '00000000-0000-4000-b000-00000000000b/%') then
    raise exception 'FAIL: user can list another user''s files';
  end if;
end $$;
-- Own folder is fine.
insert into storage.objects (bucket_id, name) values ('profile-media', '00000000-0000-4000-b000-00000000000c/ok.jpg');

-- anon: nothing.
reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select pg_temp.expect_error('select * from public.profile_media', '42501', 'anon reads profile_media');
select pg_temp.expect_error('select public.my_waitlist_position()', '42501', 'anon calls my_waitlist_position');
do $$
begin
  if exists (select 1 from storage.objects where bucket_id in ('verification', 'profile-media', 'voice-intros')) then
    raise exception 'FAIL: anon can list media';
  end if;
end $$;
reset role;

-- ---------------------------------------------------------------------------
-- Review helper: approves and admits.
-- ---------------------------------------------------------------------------
-- Clear the fake JWT so this runs as the SQL editor does (require_admin, Module 7).
select set_config('request.jwt.claims', '', true);
select public.admin_review_user('onb-test-b@example.com');
do $$
begin
  if (select verification_status from public.profiles where id = '00000000-0000-4000-b000-00000000000b') <> 'approved'
     or (select waitlist_status from public.profiles where id = '00000000-0000-4000-b000-00000000000b') <> 'admitted'
     or (select status from public.voice_intros where user_id = '00000000-0000-4000-b000-00000000000b') <> 'approved'
     or (select status from public.video_intros where user_id = '00000000-0000-4000-b000-00000000000b') <> 'approved' then
    raise exception 'FAIL: admin_review_user did not approve and admit';
  end if;
end $$;

do $$ begin raise notice 'ALL ONBOARDING CHECKS PASSED'; end $$;
select 'ALL ONBOARDING CHECKS PASSED' as result;

rollback;
