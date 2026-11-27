-- Module 2b onboarding: profile fields, verification submissions, profile media,
-- voice and video intros, storage buckets, onboarding RPCs and review helpers.
-- D-007: every table enables RLS and grants the minimum explicitly.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.review_status as enum ('pending', 'approved', 'rejected');
create type public.media_kind as enum ('photo', 'video');

-- ---------------------------------------------------------------------------
-- Profile fields
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column looking_for text[] not null default '{}',
  add column good_for text[] not null default '{}',
  add column allow_paid_unlock boolean not null default true,
  add column notifications_prompted boolean not null default false,
  add column onboarded_at timestamptz,
  add column admission_seen boolean not null default false;

-- D-012: Delhi NCR pilot cities. Tag keys match apps/mobile/src/lib/onboarding.ts.
alter table public.profiles
  add constraint profiles_city_check
    check (city is null or city in ('Delhi', 'Gurugram', 'Noida', 'Faridabad', 'Ghaziabad')),
  add constraint profiles_area_check
    check (area is null or char_length(area) between 2 and 60),
  add constraint profiles_looking_for_check
    check (looking_for <@ array['new_city', 'gym', 'trip', 'chatting']::text[]),
  add constraint profiles_good_for_check
    check (good_for <@ array['gym', 'trek', 'study', 'listener']::text[]);

comment on column public.profiles.onboarded_at is 'When onboarding_step became done. Orders the boy waitlist.';

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- Live selfie (both) and 10-second video selfie (girls). Never shown to other users.
create table public.verification_submissions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  selfie_path text not null,
  video_selfie_path text,
  status public.review_status not null default 'pending',
  reject_reason text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- Profile photos (girl 1–4, boy 3–5) and a girl's optional profile video.
create table public.profile_media (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.media_kind not null,
  storage_path text not null unique,
  position smallint not null default 0 check (position between 0 and 9),
  created_at timestamptz not null default now(),
  constraint profile_media_owner_path check (split_part(storage_path, '/', 1) = user_id::text)
);
create index profile_media_user_idx on public.profile_media (user_id, kind, position);

create table public.voice_intros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  question text not null check (char_length(question) between 5 and 140),
  storage_path text not null unique,
  duration_ms integer not null check (duration_ms between 3000 and 21000),
  status public.review_status not null default 'pending',
  reject_reason text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint voice_intros_owner_path check (split_part(storage_path, '/', 1) = user_id::text)
);
create index voice_intros_user_idx on public.voice_intros (user_id, created_at desc);

create table public.video_intros (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  duration_ms integer not null check (duration_ms between 3000 and 16000),
  status public.review_status not null default 'pending',
  reject_reason text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint video_intros_owner_path check (split_part(storage_path, '/', 1) = user_id::text)
);
create index video_intros_user_idx on public.video_intros (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- True when an uploaded object exists. Used before a row may point at it.
create function public.storage_object_exists(p_bucket text, p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from storage.objects o where o.bucket_id = p_bucket and o.name = p_path);
$$;

-- profile_media: the object must exist, and per-user limits hold.
create function public.validate_profile_media()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.user_role;
  v_count integer;
begin
  if not public.storage_object_exists('profile-media', new.storage_path) then
    raise exception 'MEDIA_NOT_UPLOADED';
  end if;

  select role into v_role from public.profiles where id = new.user_id;
  select count(*) into v_count from public.profile_media
   where user_id = new.user_id and kind = new.kind;

  if new.kind = 'photo' and v_count >= (case when v_role = 'boy' then 5 else 4 end) then
    raise exception 'TOO_MANY_PHOTOS';
  end if;
  if new.kind = 'video' and (v_role is distinct from 'girl' or v_count >= 1) then
    raise exception 'TOO_MANY_VIDEOS';
  end if;
  return new;
end;
$$;

create trigger profile_media_validate
  before insert on public.profile_media
  for each row execute function public.validate_profile_media();

revoke execute on function public.storage_object_exists(text, text) from public, anon, authenticated;
revoke execute on function public.validate_profile_media() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS and privileges (D-007)
-- ---------------------------------------------------------------------------
alter table public.verification_submissions enable row level security;
alter table public.profile_media enable row level security;
alter table public.voice_intros enable row level security;
alter table public.video_intros enable row level security;

-- verification_submissions: no user access. Status reaches the app through profiles.
revoke all on public.verification_submissions from anon, authenticated;
grant all on public.verification_submissions to service_role;

-- profile_media: owners read, add and remove their own rows.
create policy profile_media_select_own on public.profile_media
  for select to authenticated using (user_id = (select auth.uid()));
create policy profile_media_insert_own on public.profile_media
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy profile_media_delete_own on public.profile_media
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.profile_media from anon, authenticated;
grant select, delete on public.profile_media to authenticated;
grant insert (user_id, kind, storage_path, position) on public.profile_media to authenticated;
grant all on public.profile_media to service_role;

-- Intros: owners read their own. Rows are created only through the submit RPCs.
create policy voice_intros_select_own on public.voice_intros
  for select to authenticated using (user_id = (select auth.uid()));
create policy video_intros_select_own on public.video_intros
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.voice_intros, public.video_intros from anon, authenticated;
grant select on public.voice_intros, public.video_intros to authenticated;
grant all on public.voice_intros, public.video_intros to service_role;

-- New profile columns: the app writes them only through RPCs.
-- (first_name, birth_date, city, area stay directly updatable from Module 2a.)

-- ---------------------------------------------------------------------------
-- Storage (D-013): private buckets, one folder per user (<uid>/...).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('verification', 'verification', false, 26214400, array['image/jpeg', 'video/mp4']),
  ('profile-media', 'profile-media', false, 31457280, array['image/jpeg', 'video/mp4']),
  ('voice-intros', 'voice-intros', false, 5242880, array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac'])
on conflict (id) do nothing;

create policy choosy_media_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id in ('verification', 'profile-media', 'voice-intros')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy choosy_media_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('verification', 'profile-media', 'voice-intros')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy choosy_media_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id in ('verification', 'profile-media', 'voice-intros')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('verification', 'profile-media', 'voice-intros')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
-- Verification media can be replaced (upsert) but not deleted by the user.
create policy choosy_media_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('profile-media', 'voice-intros')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------------------
-- Onboarding RPCs
-- ---------------------------------------------------------------------------

-- Step 1 (both): after uploading verification/<uid>/selfie.jpg
-- (and, for girls, verification/<uid>/video-selfie.mp4).
create function public.submit_verification()
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_selfie text;
  v_video text;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.role is null then raise exception 'ROLE_REQUIRED'; end if;
  if v_profile.verification_status = 'approved' then raise exception 'ALREADY_VERIFIED'; end if;

  v_selfie := v_uid::text || '/selfie.jpg';
  v_video := case when v_profile.role = 'girl' then v_uid::text || '/video-selfie.mp4' end;
  if not public.storage_object_exists('verification', v_selfie) then
    raise exception 'SELFIE_MISSING';
  end if;
  if v_video is not null and not public.storage_object_exists('verification', v_video) then
    raise exception 'VIDEO_SELFIE_MISSING';
  end if;

  insert into public.verification_submissions (user_id, selfie_path, video_selfie_path)
  values (v_uid, v_selfie, v_video)
  on conflict (user_id) do update
    set selfie_path = excluded.selfie_path,
        video_selfie_path = excluded.video_selfie_path,
        status = 'pending',
        reject_reason = null,
        submitted_at = now(),
        reviewed_at = null;

  update public.profiles
     set verification_status = 'pending',
         onboarding_step = case when onboarding_step = 'verify' then 'profile'::public.onboarding_step
                                else onboarding_step end
   where id = v_uid
  returning * into v_profile;
  return v_profile;
end;
$$;

-- Step 2 (both): profile details. Photos must already be added to profile_media.
create function public.save_profile(
  p_first_name text,
  p_birth_date date,
  p_area text,
  p_city text,
  p_tags text[],
  p_allow_paid_unlock boolean default true
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_photos integer;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.role is null then raise exception 'ROLE_REQUIRED'; end if;
  if v_profile.onboarding_step in ('role', 'verify') then raise exception 'STEP_NOT_READY'; end if;

  if p_first_name is null or char_length(pg_catalog.btrim(p_first_name)) not between 1 and 30 then
    raise exception 'INVALID_NAME';
  end if;
  if p_birth_date is null or p_birth_date < date '1940-01-01' then raise exception 'INVALID_BIRTH_DATE'; end if;
  if p_area is null or char_length(pg_catalog.btrim(p_area)) not between 2 and 60 then
    raise exception 'INVALID_AREA';
  end if;
  if coalesce(cardinality(p_tags), 0) = 0 then raise exception 'TAGS_REQUIRED'; end if;

  select count(*) into v_photos from public.profile_media where user_id = v_uid and kind = 'photo';
  if v_photos < (case when v_profile.role = 'boy' then 3 else 1 end) then
    raise exception 'PHOTOS_REQUIRED';
  end if;

  update public.profiles
     set first_name = p_first_name,
         birth_date = p_birth_date,
         area = pg_catalog.btrim(p_area),
         city = p_city,
         looking_for = case when role = 'girl' then p_tags else '{}' end,
         good_for = case when role = 'boy' then p_tags else '{}' end,
         allow_paid_unlock = case when role = 'boy' then coalesce(p_allow_paid_unlock, true) else true end,
         onboarding_step = case
           when onboarding_step <> 'profile' then onboarding_step
           when role = 'girl' then 'done'::public.onboarding_step
           else 'voice'::public.onboarding_step end,
         onboarded_at = case
           when onboarding_step = 'profile' and role = 'girl' then now()
           else onboarded_at end
   where id = v_uid
  returning * into v_profile;
  return v_profile;
end;
$$;

-- Step 3 (boy): voice intro at voice-intros/<uid>/<file>.m4a. Also used to re-record later.
create function public.submit_voice_intro(p_path text, p_question text, p_duration_ms integer)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.role is distinct from 'boy' then raise exception 'BOYS_ONLY'; end if;
  if v_profile.onboarding_step in ('role', 'verify', 'profile') then raise exception 'STEP_NOT_READY'; end if;
  if split_part(p_path, '/', 1) <> v_uid::text or not public.storage_object_exists('voice-intros', p_path) then
    raise exception 'MEDIA_NOT_UPLOADED';
  end if;

  insert into public.voice_intros (user_id, question, storage_path, duration_ms)
  values (v_uid, pg_catalog.btrim(p_question), p_path, p_duration_ms);

  update public.profiles
     set onboarding_step = case when onboarding_step = 'voice' then 'video'::public.onboarding_step
                                else onboarding_step end
   where id = v_uid
  returning * into v_profile;
  return v_profile;
end;
$$;

-- Step 4 (boy): video intro at profile-media/<uid>/<file>.mp4. Finishes onboarding.
create function public.submit_video_intro(p_path text, p_duration_ms integer)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_profile from public.profiles where id = v_uid for update;
  if v_profile.role is distinct from 'boy' then raise exception 'BOYS_ONLY'; end if;
  if v_profile.onboarding_step in ('role', 'verify', 'profile', 'voice') then raise exception 'STEP_NOT_READY'; end if;
  if split_part(p_path, '/', 1) <> v_uid::text or not public.storage_object_exists('profile-media', p_path) then
    raise exception 'MEDIA_NOT_UPLOADED';
  end if;

  insert into public.video_intros (user_id, storage_path, duration_ms)
  values (v_uid, p_path, p_duration_ms);

  update public.profiles
     set onboarding_step = 'done',
         onboarded_at = coalesce(onboarded_at, now())
   where id = v_uid
  returning * into v_profile;
  return v_profile;
end;
$$;

create function public.mark_notifications_prompted()
returns public.profiles
language sql
security definer
set search_path = ''
as $$
  update public.profiles set notifications_prompted = true
   where id = auth.uid()
  returning *;
$$;

create function public.mark_admission_seen()
returns public.profiles
language sql
security definer
set search_path = ''
as $$
  update public.profiles set admission_seen = true
   where id = auth.uid() and waitlist_status = 'admitted'
  returning *;
$$;

-- Waitlist position among waiting boys in the same city (1 = next in).
create function public.my_waitlist_position()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select case when me.waitlist_status <> 'waiting' or me.onboarded_at is null then null
         else (select count(*)::integer + 1
                 from public.profiles p
                where p.role = 'boy'
                  and p.waitlist_status = 'waiting'
                  and p.city is not distinct from me.city
                  and p.onboarded_at < me.onboarded_at)
         end
    from public.profiles me
   where me.id = auth.uid();
$$;

revoke execute on function public.submit_verification() from public, anon;
revoke execute on function public.save_profile(text, date, text, text, text[], boolean) from public, anon;
revoke execute on function public.submit_voice_intro(text, text, integer) from public, anon;
revoke execute on function public.submit_video_intro(text, integer) from public, anon;
revoke execute on function public.mark_notifications_prompted() from public, anon;
revoke execute on function public.mark_admission_seen() from public, anon;
revoke execute on function public.my_waitlist_position() from public, anon;
grant execute on function public.submit_verification() to authenticated;
grant execute on function public.save_profile(text, date, text, text, text[], boolean) to authenticated;
grant execute on function public.submit_voice_intro(text, text, integer) to authenticated;
grant execute on function public.submit_video_intro(text, integer) to authenticated;
grant execute on function public.mark_notifications_prompted() to authenticated;
grant execute on function public.mark_admission_seen() to authenticated;
grant execute on function public.my_waitlist_position() to authenticated;

-- ---------------------------------------------------------------------------
-- Review helpers (until the Module 7 admin panel). SQL editor / service role only.
-- ---------------------------------------------------------------------------

-- Approves (or rejects) a user's verification and latest intros by email.
-- Boys are admitted from the waitlist when p_admit is true.
create function public.admin_review_user(p_email text, p_approve boolean default true, p_admit boolean default true, p_reason text default null)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_status public.review_status := case when p_approve then 'approved' else 'rejected' end;
  v_profile public.profiles;
begin
  select id into v_uid from auth.users where lower(email) = lower(p_email);
  if v_uid is null then raise exception 'USER_NOT_FOUND'; end if;

  update public.verification_submissions
     set status = v_status, reject_reason = p_reason, reviewed_at = now()
   where user_id = v_uid;
  update public.voice_intros
     set status = v_status, reject_reason = p_reason, reviewed_at = now()
   where id = (select id from public.voice_intros where user_id = v_uid order by created_at desc limit 1);
  update public.video_intros
     set status = v_status, reject_reason = p_reason, reviewed_at = now()
   where id = (select id from public.video_intros where user_id = v_uid order by created_at desc limit 1);

  update public.profiles
     set verification_status = case when exists (select 1 from public.verification_submissions where user_id = v_uid)
                                     then v_status::text::public.verification_status
                                     else verification_status end,
         waitlist_status = case when role = 'boy' and p_approve and p_admit then 'admitted'::public.waitlist_status
                                else waitlist_status end
   where id = v_uid
  returning * into v_profile;
  return v_profile;
end;
$$;

revoke execute on function public.admin_review_user(text, boolean, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_review_user(text, boolean, boolean, text) to service_role;
