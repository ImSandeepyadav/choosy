-- Modules 3–5: discovery, questions, friend requests, friendships and chat (levels 1–5),
-- Question of the day, photo requests and unlocks, tags, reports and blocks.
-- Cross-user reads go through security definer RPCs that return only what a screen needs;
-- the tables themselves are readable only by their participants (D-007).

-- ---------------------------------------------------------------------------
-- Profile and media additions
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column admitted_at timestamptz,
  add column hidden_for_review boolean not null default false,
  add column is_admin boolean not null default false;

-- Boys admitted before this migration count as admitted now.
update public.profiles set admitted_at = now() where waitlist_status = 'admitted' and admitted_at is null;

-- A tiny blurred copy (made on the phone at upload) is the only version anyone else sees by default.
alter table public.profile_media
  add column blur_path text,
  add constraint profile_media_blur_owner check (blur_path is null or split_part(blur_path, '/', 1) = user_id::text);
grant insert (blur_path) on public.profile_media to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('profile-blur', 'profile-blur', false, 1048576, array['image/jpeg']),
  ('voice-replies', 'voice-replies', false, 5242880, array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac']),
  ('chat-voice', 'chat-voice', false, 5242880, array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac'])
on conflict (id) do nothing;

-- Owners write their own folder in every Choosy bucket.
drop policy choosy_media_select_own on storage.objects;
drop policy choosy_media_insert_own on storage.objects;
drop policy choosy_media_update_own on storage.objects;
drop policy choosy_media_delete_own on storage.objects;

create policy choosy_media_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id in ('verification', 'profile-media', 'voice-intros', 'profile-blur', 'voice-replies', 'chat-voice')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy choosy_media_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('verification', 'profile-media', 'voice-intros', 'profile-blur', 'voice-replies', 'chat-voice')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy choosy_media_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id in ('verification', 'profile-media', 'voice-intros', 'profile-blur', 'voice-replies', 'chat-voice')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('verification', 'profile-media', 'voice-intros', 'profile-blur', 'voice-replies', 'chat-voice')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy choosy_media_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('profile-media', 'voice-intros', 'profile-blur')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.request_status as enum ('pending', 'accepted', 'declined', 'cancelled');
create type public.question_status as enum ('pending', 'answered', 'declined');
create type public.friendship_status as enum ('active', 'frozen', 'ended');
create type public.message_kind as enum ('text', 'voice', 'system');
create type public.photo_request_status as enum ('pending', 'photo', 'photo_video', 'declined');
create type public.report_reason as enum ('contact', 'abuse', 'fake', 'money', 'other');
create type public.report_status as enum ('open', 'actioned', 'dismissed');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  girl_id uuid not null references public.profiles (id) on delete cascade,
  boy_id uuid not null references public.profiles (id) on delete cascade,
  text text not null check (char_length(text) between 5 and 140),
  status public.question_status not null default 'pending',
  answer_path text,
  answer_duration_ms integer check (answer_duration_ms is null or answer_duration_ms between 2000 and 31000),
  girl_dismissed boolean not null default false,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index questions_boy_idx on public.questions (boy_id, status, created_at desc);
create index questions_girl_idx on public.questions (girl_id, created_at desc);
create unique index questions_one_pending on public.questions (girl_id, boy_id) where status = 'pending';

create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  girl_id uuid not null references public.profiles (id) on delete cascade,
  boy_id uuid not null references public.profiles (id) on delete cascade,
  status public.request_status not null default 'pending',
  paid_with_coins boolean not null default false,
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create index friend_requests_boy_idx on public.friend_requests (boy_id, status, created_at desc);
create index friend_requests_girl_idx on public.friend_requests (girl_id, created_at desc);
create unique index friend_requests_one_pending on public.friend_requests (girl_id, boy_id) where status = 'pending';

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  girl_id uuid not null references public.profiles (id) on delete cascade,
  boy_id uuid not null references public.profiles (id) on delete cascade,
  level smallint not null default 1 check (level between 1 and 5),
  status public.friendship_status not null default 'active',
  active_days integer not null default 0,
  girl_revealed boolean not null default false,
  boy_revealed boolean not null default false,
  girl_bf_confirm boolean not null default false,
  boy_bf_confirm boolean not null default false,
  girl_level_seen smallint not null default 1,
  boy_level_seen smallint not null default 1,
  created_at timestamptz not null default now(),
  level_changed_at timestamptz not null default now(),
  last_message_at timestamptz,
  ended_at timestamptz,
  unique (girl_id, boy_id)
);
create index friendships_boy_idx on public.friendships (boy_id, status);
create index friendships_girl_idx on public.friendships (girl_id, status);

create table public.friendship_days (
  friendship_id uuid not null references public.friendships (id) on delete cascade,
  day date not null,
  girl_sent boolean not null default false,
  boy_sent boolean not null default false,
  primary key (friendship_id, day)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  friendship_id uuid not null references public.friendships (id) on delete cascade,
  sender_id uuid references public.profiles (id) on delete set null,
  kind public.message_kind not null,
  body text check (body is null or char_length(body) between 1 and 1000),
  voice_path text,
  duration_ms integer,
  blocked boolean not null default false,
  -- System notices for one side only ("Rohit viewed your photo"). Null = both.
  visible_to uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index messages_friendship_idx on public.messages (friendship_id, created_at);

create table public.qotd_answers (
  friendship_id uuid not null references public.friendships (id) on delete cascade,
  day date not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  answer text not null check (char_length(answer) between 1 and 200),
  created_at timestamptz not null default now(),
  primary key (friendship_id, day, user_id)
);

create table public.photo_requests (
  id uuid primary key default gen_random_uuid(),
  friendship_id uuid not null references public.friendships (id) on delete cascade,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  status public.photo_request_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz
);
create index photo_requests_friendship_idx on public.photo_requests (friendship_id, created_at desc);

create table public.media_unlocks (
  id uuid primary key default gen_random_uuid(),
  viewer_id uuid not null references public.profiles (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  friendship_id uuid references public.friendships (id) on delete set null,
  includes_video boolean not null default false,
  coins integer not null default 0,
  created_at timestamptz not null default now()
);
create index media_unlocks_pair_idx on public.media_unlocks (viewer_id, owner_id);

create table public.profile_tags (
  giver_id uuid not null references public.profiles (id) on delete cascade,
  receiver_id uuid not null references public.profiles (id) on delete cascade,
  tag text not null check (tag in ('respectful', 'listener', 'funny', 'helpful')),
  created_at timestamptz not null default now(),
  primary key (giver_id, receiver_id, tag)
);
create index profile_tags_receiver_idx on public.profile_tags (receiver_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  friendship_id uuid references public.friendships (id) on delete set null,
  reason public.report_reason not null,
  details text check (details is null or char_length(details) <= 500),
  also_block boolean not null default false,
  status public.report_status not null default 'open',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewer_note text
);
create index reports_status_idx on public.reports (status, created_at);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

-- Profile views and voice plays (Requests header, Plus weekly report). One per girl, boy, kind and day.
create table public.profile_events (
  boy_id uuid not null references public.profiles (id) on delete cascade,
  girl_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('view', 'voice_play')),
  day date not null,
  primary key (boy_id, girl_id, kind, day)
);

-- ---------------------------------------------------------------------------
-- RLS (D-007). Writes happen only through the RPCs below.
-- ---------------------------------------------------------------------------
alter table public.questions enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.friendship_days enable row level security;
alter table public.messages enable row level security;
alter table public.qotd_answers enable row level security;
alter table public.photo_requests enable row level security;
alter table public.media_unlocks enable row level security;
alter table public.profile_tags enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;
alter table public.profile_events enable row level security;

create policy questions_select_party on public.questions
  for select to authenticated using ((select auth.uid()) in (girl_id, boy_id));
create policy friend_requests_select_party on public.friend_requests
  for select to authenticated using ((select auth.uid()) in (girl_id, boy_id));
create policy friendships_select_party on public.friendships
  for select to authenticated using ((select auth.uid()) in (girl_id, boy_id));
create policy messages_select_party on public.messages
  for select to authenticated
  using (
    (visible_to is null or visible_to = (select auth.uid()))
    and exists (select 1 from public.friendships f
                 where f.id = friendship_id and (select auth.uid()) in (f.girl_id, f.boy_id))
  );
create policy photo_requests_select_party on public.photo_requests
  for select to authenticated using ((select auth.uid()) in (requester_id, owner_id));
create policy profile_tags_select_own on public.profile_tags
  for select to authenticated using ((select auth.uid()) in (giver_id, receiver_id));
create policy blocks_select_own on public.blocks
  for select to authenticated using (blocker_id = (select auth.uid()));
create policy reports_select_own on public.reports
  for select to authenticated using (reporter_id = (select auth.uid()));

revoke all on public.questions, public.friend_requests, public.friendships, public.friendship_days,
  public.messages, public.qotd_answers, public.photo_requests, public.media_unlocks, public.profile_tags,
  public.reports, public.blocks, public.profile_events from anon, authenticated;
grant select on public.questions, public.friend_requests, public.friendships, public.messages,
  public.photo_requests, public.profile_tags, public.blocks, public.reports to authenticated;
grant all on public.questions, public.friend_requests, public.friendships, public.friendship_days,
  public.messages, public.qotd_answers, public.photo_requests, public.media_unlocks, public.profile_tags,
  public.reports, public.blocks, public.profile_events to service_role;

-- Live chat.
alter publication supabase_realtime add table public.messages, public.friendships;

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by users)
-- ---------------------------------------------------------------------------
create function public.is_blocked_between(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.blocks
                  where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a));
$$;

-- New friendships still at Level 1–2. At 3 a boy is hidden from feeds and can't accept more.
create function public.boy_open_slots_used(p_boy uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.friendships
   where boy_id = p_boy and status = 'active' and level <= 2;
$$;

create function public.age_years(p_dob date)
returns integer
language sql
stable
set search_path = ''
as $$
  select case when p_dob is null then null
         else extract(year from pg_catalog.age(public.choosy_today(), p_dob))::integer end;
$$;

-- Boy is approved, admitted, has an approved voice intro and isn't hidden.
create function public.boy_is_live(p_boy uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = p_boy and p.role = 'boy' and p.onboarding_step = 'done'
       and p.waitlist_status = 'admitted' and p.verification_status = 'approved'
       and not p.is_banned and not p.hidden_for_review
       and exists (select 1 from public.voice_intros v where v.user_id = p.id and v.status = 'approved')
  );
$$;

create function public.tag_label(p_tag text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case p_tag when 'respectful' then 'Respectful' when 'listener' then 'Good listener'
                    when 'funny' then 'Funny' when 'helpful' then 'Helpful' else p_tag end;
$$;

-- Card data for one boy, as a girl sees it (feed, boy profile, chat header).
create function public.boy_card(p_boy uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'first_name', p.first_name,
    'age', public.age_years(p.birth_date),
    'area', p.area,
    'city', p.city,
    'good_for', p.good_for,
    'allow_paid_unlock', p.allow_paid_unlock,
    'trusted', (select count(distinct giver_id) from public.profile_tags t where t.receiver_id = p.id) >= 2,
    'super_friend', (select count(distinct giver_id) from public.profile_tags t where t.receiver_id = p.id) >= 5,
    'is_new', coalesce(p.admitted_at > now() - interval '14 days', true),
    'selfie_verified', p.verification_status = 'approved',
    'boosted', public.is_boosted(p.id),
    'girl_tags', coalesce((select jsonb_agg(public.tag_label(tag) order by n desc, tag)
                             from (select tag, count(*) n from public.profile_tags t where t.receiver_id = p.id group by tag) x), '[]'::jsonb),
    'voice', (select jsonb_build_object('path', v.storage_path, 'question', v.question, 'duration_ms', v.duration_ms)
                from public.voice_intros v where v.user_id = p.id and v.status = 'approved'
               order by v.created_at desc limit 1),
    'blur_path', (select m.blur_path from public.profile_media m
                   where m.user_id = p.id and m.kind = 'photo' order by m.position, m.created_at limit 1),
    'photo_count', (select count(*) from public.profile_media m where m.user_id = p.id and m.kind = 'photo')
  )
  from public.profiles p where p.id = p_boy;
$$;

-- Card data for one girl, as a boy sees it (requests, chats). No photo beyond the blur.
create function public.girl_card(p_girl uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id,
    'first_name', p.first_name,
    'age', public.age_years(p.birth_date),
    'area', p.area,
    'city', p.city,
    'looking_for', p.looking_for,
    'blur_path', (select m.blur_path from public.profile_media m
                   where m.user_id = p.id and m.kind = 'photo' order by m.position, m.created_at limit 1)
  )
  from public.profiles p where p.id = p_girl;
$$;

create function public.girl_limits(p_girl uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'premium', public.has_plan(p_girl, 'premium'),
    'requests_per_day', case when public.has_plan(p_girl, 'premium') then 10 else 5 end,
    'questions_per_day', case when public.has_plan(p_girl, 'premium') then 5 else 1 end,
    'requests_today', (select count(*) from public.friend_requests r
                        where r.girl_id = p_girl and not r.paid_with_coins
                          and (r.created_at at time zone 'Asia/Kolkata')::date = public.choosy_today()),
    'questions_today', (select count(*) from public.questions q
                         where q.girl_id = p_girl
                           and (q.created_at at time zone 'Asia/Kolkata')::date = public.choosy_today())
  );
$$;

-- Contact details (phone numbers, handles, links) are blocked in chat until Level 4.
create function public.has_contact_info(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_text ~ '\d[\d\s.()-]{7,}\d'
      or p_text ~* '(https?://|www\.|\.(com|in|net|org|me|io)\b|t\.me/|wa\.me/)'
      or p_text ~* '(^|\s)@[a-z0-9._]{3,}'
      or p_text ~* '\m(insta|instagram|snapchat|snap|telegram|whatsapp|watsapp|whats app)\M';
$$;

-- Question of the day: the same question for everyone on a given day.
create function public.qotd_text(p_day date)
returns text
language sql
immutable
set search_path = ''
as $$
  select (array[
    'What''s your favourite food?',
    'What song is stuck in your head?',
    'Mountains or beaches?',
    'What''s a small thing that made you smile this week?',
    'What''s the best advice you''ve ever got?',
    'What would you do with a free Sunday?',
    'Which movie can you watch again and again?',
    'Chai or coffee, and how?',
    'What''s a skill you want to learn this year?',
    'What''s your go-to street food?'
  ])[1 + ((p_day - date '2026-01-01') % 10)];
$$;

create function public.level_name(p_level smallint)
returns text
language sql
immutable
set search_path = ''
as $$
  select (array['Stranger', 'Acquaintance', 'Friend', 'Close friend', 'Best Friend'])[p_level];
$$;

-- Recomputes active days and the level (21 Friendship ladder). Adds a system message on change.
create function public.refresh_friendship(p_friendship uuid)
returns public.friendships
language plpgsql
security definer
set search_path = ''
as $$
declare
  f public.friendships;
  v_today date := public.choosy_today();
  v_active integer;
  v_14 integer;
  v_30 integer;
  v_level smallint;
begin
  select * into f from public.friendships where id = p_friendship for update;
  select count(*) filter (where girl_sent and boy_sent),
         count(*) filter (where girl_sent and boy_sent and day > v_today - 14),
         count(*) filter (where girl_sent and boy_sent and day > v_today - 30)
    into v_active, v_14, v_30
    from public.friendship_days where friendship_id = p_friendship;

  v_level := f.level;
  if v_level = 1 and v_active >= 3 then v_level := 2; end if;
  if v_level = 2 and f.girl_revealed and f.boy_revealed then v_level := 3; end if;
  if v_level = 3 and v_14 >= 10 then v_level := 4; end if;
  if v_level = 4 and v_30 >= 20 and f.girl_bf_confirm and f.boy_bf_confirm then v_level := 5; end if;
  -- Best Friend expires after 30 days without chatting.
  if v_level = 5 and coalesce(f.last_message_at, f.created_at) < now() - interval '30 days' then
    v_level := 4;
  end if;

  update public.friendships
     set active_days = v_active,
         level = v_level,
         level_changed_at = case when v_level <> f.level then now() else level_changed_at end,
         girl_bf_confirm = case when v_level < f.level then false else girl_bf_confirm end,
         boy_bf_confirm = case when v_level < f.level then false else boy_bf_confirm end
   where id = p_friendship
  returning * into f;

  return f;
end;
$$;

-- Level-change notice, written by the callers that can change the level.
create function public.note_level_change(p_friendship uuid, p_old smallint, p_new smallint)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.messages (friendship_id, sender_id, kind, body)
  select p_friendship, null, 'system', 'Level ' || p_new || ' unlocked: ' || public.level_name(p_new)
   where p_new > p_old;
$$;

-- Who may read a stored object beyond its owner (storage policy below).
create function public.can_read_object(p_bucket text, p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_me public.profiles;
  v_kind text;
  f public.friendships;
begin
  if v_uid is null then return false; end if;
  select * into v_me from public.profiles where id = v_uid;
  if v_me.is_admin then return true; end if;
  if v_me.is_banned or v_me.onboarding_step <> 'done' then return false; end if;
  begin
    v_owner := split_part(p_name, '/', 1)::uuid;
  exception when others then
    return false;
  end;
  if v_owner = v_uid then return true; end if;
  if public.is_blocked_between(v_uid, v_owner) then return false; end if;

  if p_bucket = 'profile-blur' then
    return true;
  elsif p_bucket = 'voice-intros' then
    return exists (select 1 from public.voice_intros v where v.storage_path = p_name and v.status = 'approved')
       and (v_me.role = 'girl' or exists (select 1 from public.friendships x
                                           where x.boy_id = v_owner and x.girl_id = v_uid));
  elsif p_bucket = 'voice-replies' then
    return exists (select 1 from public.questions q where q.answer_path = p_name and q.girl_id = v_uid);
  elsif p_bucket = 'chat-voice' then
    return exists (select 1 from public.messages m join public.friendships x on x.id = m.friendship_id
                    where m.voice_path = p_name and v_uid in (x.girl_id, x.boy_id));
  elsif p_bucket = 'profile-media' then
    select case when exists (select 1 from public.profile_media pm where pm.storage_path = p_name and pm.kind = 'photo')
                then 'photo' else 'video' end into v_kind;
    select * into f from public.friendships
     where status <> 'ended' and ((girl_id = v_uid and boy_id = v_owner) or (boy_id = v_uid and girl_id = v_owner));
    if f.id is not null and f.level >= 3 then return true; end if;
    return exists (select 1 from public.media_unlocks u
                    where u.viewer_id = v_uid and u.owner_id = v_owner
                      and (v_kind = 'photo' or u.includes_video));
  end if;
  return false;
end;
$$;

create policy choosy_media_select_shared on storage.objects
  for select to authenticated
  using (
    bucket_id in ('profile-media', 'voice-intros', 'profile-blur', 'voice-replies', 'chat-voice', 'verification')
    and public.can_read_object(bucket_id, name)
  );

-- ---------------------------------------------------------------------------
-- Module 3: Discover (girl)
-- ---------------------------------------------------------------------------

-- Header counts for Discover (frame 10) and the daily-limit state (S2).
create function public.discover_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.girl_limits(auth.uid())
      || jsonb_build_object(
           'verified', (select verification_status = 'approved' from public.profiles where id = auth.uid()),
           'coins', public.coin_balance(auth.uid()));
$$;

-- Feed of live boys for the signed-in girl (frames 10, 11). Purpose keys: gym, trip, new_city, chatting.
create function public.discover_feed(
  p_purpose text default null,
  p_city text default null,
  p_trusted_only boolean default false,
  p_limit integer default 30
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.profiles;
  v_trusted boolean := p_trusted_only;
begin
  select * into v_me from public.profiles where id = v_uid;
  if v_me.role is distinct from 'girl' or v_me.onboarding_step <> 'done' then raise exception 'GIRLS_ONLY'; end if;
  if v_trusted and not public.has_plan(v_uid, 'premium') then raise exception 'PREMIUM_REQUIRED'; end if;

  return coalesce((
    select jsonb_agg(card order by boosted desc, trusted desc, rank)
      from (
        select public.boy_card(p.id) as card,
               public.is_boosted(p.id) as boosted,
               (select count(distinct giver_id) from public.profile_tags t where t.receiver_id = p.id) >= 2 as trusted,
               md5(p.id::text || public.choosy_today()::text) as rank
          from public.profiles p
         where p.role = 'boy'
           and public.boy_is_live(p.id)
           and public.boy_open_slots_used(p.id) < 3
           and not public.is_blocked_between(v_uid, p.id)
           and not exists (select 1 from public.friendships f where f.girl_id = v_uid and f.boy_id = p.id)
           and not exists (select 1 from public.friend_requests r
                            where r.girl_id = v_uid and r.boy_id = p.id and r.status in ('pending', 'accepted', 'declined'))
           and (p_city is null or p.city = p_city)
           and (p_purpose is null
                or (p_purpose = 'gym' and 'gym' = any (p.good_for))
                or (p_purpose = 'trip' and 'trek' = any (p.good_for))
                or p_purpose in ('new_city', 'chatting'))
           and (not v_trusted or (select count(distinct giver_id) from public.profile_tags t where t.receiver_id = p.id) >= 2)
         order by 2 desc, 3 desc, 4
         limit greatest(1, least(p_limit, 50))
      ) feed
  ), '[]'::jsonb);
end;
$$;

-- One boy's profile (frame 12). Records a view for his counts.
create function public.view_boy(p_boy uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.user_role;
begin
  select role into v_role from public.profiles where id = v_uid;
  if v_role is distinct from 'girl' then raise exception 'GIRLS_ONLY'; end if;
  if not public.boy_is_live(p_boy) or public.is_blocked_between(v_uid, p_boy) then raise exception 'NOT_AVAILABLE'; end if;
  insert into public.profile_events (boy_id, girl_id, kind, day)
  values (p_boy, v_uid, 'view', public.choosy_today()) on conflict do nothing;
  return public.boy_card(p_boy) || jsonb_build_object(
    'pending_question', exists (select 1 from public.questions q where q.girl_id = v_uid and q.boy_id = p_boy and q.status = 'pending'),
    'request_status', (select r.status from public.friend_requests r where r.girl_id = v_uid and r.boy_id = p_boy
                        order by r.created_at desc limit 1)
  );
end;
$$;

create function public.record_voice_play(p_boy uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.profile_events (boy_id, girl_id, kind, day)
  select p_boy, auth.uid(), 'voice_play', public.choosy_today()
   where (select role from public.profiles where id = auth.uid()) = 'girl'
  on conflict do nothing;
$$;

-- Frame 13. Free: 1 a day (Premium: 5).
create function public.send_question(p_boy uuid, p_text text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.profiles;
  v_limits jsonb;
  v_id uuid;
begin
  select * into v_me from public.profiles where id = v_uid for update;
  if v_me.role is distinct from 'girl' then raise exception 'GIRLS_ONLY'; end if;
  if v_me.verification_status <> 'approved' then raise exception 'NOT_VERIFIED'; end if;
  if not public.boy_is_live(p_boy) or public.is_blocked_between(v_uid, p_boy) then raise exception 'NOT_AVAILABLE'; end if;
  if exists (select 1 from public.friendships f where f.girl_id = v_uid and f.boy_id = p_boy) then raise exception 'ALREADY_FRIENDS'; end if;
  if exists (select 1 from public.questions q where q.girl_id = v_uid and q.boy_id = p_boy and q.status = 'pending') then
    raise exception 'QUESTION_PENDING';
  end if;
  v_limits := public.girl_limits(v_uid);
  if (v_limits->>'questions_today')::int >= (v_limits->>'questions_per_day')::int then raise exception 'DAILY_QUESTION_LIMIT'; end if;
  if p_text is null or char_length(pg_catalog.btrim(p_text)) not between 5 and 140 then raise exception 'INVALID_QUESTION'; end if;
  if public.has_contact_info(p_text) then raise exception 'CONTACT_INFO'; end if;

  insert into public.questions (girl_id, boy_id, text) values (v_uid, p_boy, pg_catalog.btrim(p_text)) returning id into v_id;
  return jsonb_build_object('id', v_id) || public.girl_limits(v_uid);
end;
$$;

-- Frames 10, 12, 14 and S2. Free: 5 a day (Premium: 10); one more costs 10 coins.
create function public.send_friend_request(p_boy uuid, p_use_coins boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.profiles;
  v_limits jsonb;
  v_paid boolean := false;
  v_id uuid := gen_random_uuid();
begin
  select * into v_me from public.profiles where id = v_uid for update;
  if v_me.role is distinct from 'girl' then raise exception 'GIRLS_ONLY'; end if;
  if v_me.verification_status <> 'approved' then raise exception 'NOT_VERIFIED'; end if;
  if not public.boy_is_live(p_boy) or public.is_blocked_between(v_uid, p_boy) then raise exception 'NOT_AVAILABLE'; end if;
  if public.boy_open_slots_used(p_boy) >= 3 then raise exception 'SLOTS_FULL'; end if;
  if exists (select 1 from public.friendships f where f.girl_id = v_uid and f.boy_id = p_boy) then raise exception 'ALREADY_FRIENDS'; end if;
  if exists (select 1 from public.friend_requests r where r.girl_id = v_uid and r.boy_id = p_boy and r.status in ('pending', 'declined')) then
    raise exception 'REQUEST_EXISTS';
  end if;
  v_limits := public.girl_limits(v_uid);
  if (v_limits->>'requests_today')::int >= (v_limits->>'requests_per_day')::int then
    if not p_use_coins then raise exception 'DAILY_REQUEST_LIMIT'; end if;
    perform public.spend_coins(v_uid, 10, 'extra_request', v_id);
    v_paid := true;
  end if;

  insert into public.friend_requests (id, girl_id, boy_id, paid_with_coins) values (v_id, v_uid, p_boy, v_paid);
  update public.questions set girl_dismissed = true where girl_id = v_uid and boy_id = p_boy and status = 'answered';
  return jsonb_build_object('id', v_id) || public.girl_limits(v_uid);
end;
$$;

-- ---------------------------------------------------------------------------
-- Module 4: Requests (boy)
-- ---------------------------------------------------------------------------

-- Frame 28: requests and questions, slots, Boost and views.
create function public.boy_inbox()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.user_role;
begin
  select role into v_role from public.profiles where id = v_uid;
  if v_role is distinct from 'boy' then raise exception 'BOYS_ONLY'; end if;
  return jsonb_build_object(
    'slots_used', public.boy_open_slots_used(v_uid),
    'boost_until', (select max(ends_at) from public.boosts where user_id = v_uid and ends_at > now()),
    'views_today', (select count(*) from public.profile_events e where e.boy_id = v_uid and e.kind = 'view' and e.day = public.choosy_today()),
    'coins', public.coin_balance(v_uid),
    'slot_friendships', coalesce((
      select jsonb_agg(jsonb_build_object('friendship_id', f.id, 'level', f.level, 'active_days', f.active_days,
                                          'girl', public.girl_card(f.girl_id)) order by f.created_at)
        from public.friendships f where f.boy_id = v_uid and f.status = 'active' and f.level <= 2), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(item order by created_at desc) from (
        select jsonb_build_object('type', 'question', 'id', q.id, 'text', q.text, 'created_at', q.created_at,
                                  'girl', public.girl_card(q.girl_id)) as item, q.created_at
          from public.questions q
         where q.boy_id = v_uid and q.status = 'pending' and not public.is_blocked_between(v_uid, q.girl_id)
        union all
        select jsonb_build_object('type', 'request', 'id', r.id, 'created_at', r.created_at,
                                  'girl', public.girl_card(r.girl_id)), r.created_at
          from public.friend_requests r
         where r.boy_id = v_uid and r.status = 'pending' and not public.is_blocked_between(v_uid, r.girl_id)
      ) x), '[]'::jsonb)
  );
end;
$$;

-- Frame 29: voice reply (up to 30 s) at voice-replies/<boy>/<question>.m4a.
create function public.answer_question(p_question uuid, p_path text, p_duration_ms integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  q public.questions;
begin
  select * into q from public.questions where id = p_question for update;
  if q.id is null or q.boy_id <> v_uid then raise exception 'NOT_FOUND'; end if;
  if q.status <> 'pending' then raise exception 'ALREADY_ANSWERED'; end if;
  if split_part(p_path, '/', 1) <> v_uid::text or not public.storage_object_exists('voice-replies', p_path) then
    raise exception 'MEDIA_NOT_UPLOADED';
  end if;
  update public.questions
     set status = 'answered', answer_path = p_path, answer_duration_ms = p_duration_ms, answered_at = now()
   where id = p_question;
end;
$$;

create function public.decline_question(p_question uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.questions set status = 'declined', answered_at = now()
   where id = p_question and boy_id = auth.uid() and status = 'pending';
$$;

-- Frames 28, 28b. Accepting opens the chat at Level 1 if a slot is free.
create function public.respond_friend_request(p_request uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  r public.friend_requests;
  v_friendship uuid;
  v_name text;
begin
  perform 1 from public.profiles where id = v_uid for update;
  select * into r from public.friend_requests where id = p_request for update;
  if r.id is null or r.boy_id <> v_uid then raise exception 'NOT_FOUND'; end if;
  if r.status <> 'pending' then raise exception 'ALREADY_ANSWERED'; end if;

  if not p_accept then
    update public.friend_requests set status = 'declined', responded_at = now() where id = p_request;
    return jsonb_build_object('status', 'declined');
  end if;

  if public.boy_open_slots_used(v_uid) >= 3 then raise exception 'SLOTS_FULL'; end if;
  if public.is_blocked_between(v_uid, r.girl_id) then raise exception 'NOT_AVAILABLE'; end if;

  update public.friend_requests set status = 'accepted', responded_at = now() where id = p_request;
  insert into public.friendships (girl_id, boy_id) values (r.girl_id, v_uid)
  on conflict (girl_id, boy_id) do update set status = 'active', ended_at = null
  returning id into v_friendship;
  select first_name into v_name from public.profiles where id = r.girl_id;
  insert into public.messages (friendship_id, sender_id, kind, body)
  values (v_friendship, null, 'system', coalesce(v_name, 'She') || ' started the chat');
  return jsonb_build_object('status', 'accepted', 'friendship_id', v_friendship);
end;
$$;

-- ---------------------------------------------------------------------------
-- Module 5: chats
-- ---------------------------------------------------------------------------

-- Chats list (frames 18, 30b, S12) with the notices shown above it.
create function public.my_chats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.user_role;
begin
  select role into v_role from public.profiles where id = v_uid;
  return jsonb_build_object(
    'role', v_role,
    'slots_used', case when v_role = 'boy' then public.boy_open_slots_used(v_uid) end,
    'chats', coalesce((
      select jsonb_agg(jsonb_build_object(
               'friendship_id', f.id,
               'level', f.level,
               'status', f.status,
               'level_up_unseen', case when v_role = 'girl' then f.level > f.girl_level_seen else f.level > f.boy_level_seen end,
               'partner', case when v_role = 'girl' then public.boy_card(f.boy_id) else public.girl_card(f.girl_id) end,
               'last', (select jsonb_build_object('kind', m.kind, 'body', m.body, 'blocked', m.blocked,
                                                  'duration_ms', m.duration_ms, 'mine', m.sender_id = v_uid, 'at', m.created_at)
                          from public.messages m
                         where m.friendship_id = f.id and (m.visible_to is null or m.visible_to = v_uid)
                         order by m.created_at desc limit 1),
               'photo_request_pending', exists (select 1 from public.photo_requests pr
                                                 where pr.friendship_id = f.id and pr.owner_id = v_uid and pr.status = 'pending'))
             order by coalesce(f.last_message_at, f.created_at) desc)
        from public.friendships f
       where v_uid in (f.girl_id, f.boy_id) and f.status <> 'ended'), '[]'::jsonb),
    -- Girl: boys' voice answers she hasn't acted on, and requests still waiting.
    'answers', case when v_role = 'girl' then coalesce((
      select jsonb_agg(jsonb_build_object('question_id', q.id, 'text', q.text, 'answer_path', q.answer_path,
                                          'duration_ms', q.answer_duration_ms, 'answered_at', q.answered_at,
                                          'boy', public.boy_card(q.boy_id)) order by q.answered_at desc)
        from public.questions q
       where q.girl_id = v_uid and q.status = 'answered' and not q.girl_dismissed
         and not public.is_blocked_between(v_uid, q.boy_id)), '[]'::jsonb) end,
    'pending_sent', case when v_role = 'girl' then coalesce((
      select jsonb_agg(jsonb_build_object('first_name', p.first_name, 'created_at', r.created_at) order by r.created_at desc)
        from public.friend_requests r join public.profiles p on p.id = r.boy_id
       where r.girl_id = v_uid and r.status = 'pending'), '[]'::jsonb) end,
    -- Boy: questions he answered that are waiting on the girl.
    'answered_waiting', case when v_role = 'boy' then coalesce((
      select jsonb_agg(p.first_name order by q.answered_at desc)
        from public.questions q join public.profiles p on p.id = q.girl_id
       where q.boy_id = v_uid and q.status = 'answered' and not q.girl_dismissed), '[]'::jsonb) end
  );
end;
$$;

create function public.dismiss_answer(p_question uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.questions set girl_dismissed = true where id = p_question and girl_id = auth.uid();
$$;

-- Everything a chat screen needs besides the messages (frames 19, 20, 25b, 31, S5, S6).
create function public.chat_state(p_friendship uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  f public.friendships;
  v_girl boolean;
  v_partner uuid;
  v_today date := public.choosy_today();
  v_14 integer;
  v_30 integer;
  v_pr public.photo_requests;
  v_mine text;
  v_theirs text;
begin
  select * into f from public.friendships where id = p_friendship;
  if f.id is null or v_uid not in (f.girl_id, f.boy_id) then raise exception 'NOT_FOUND'; end if;
  if f.level = 5 then
    f := public.refresh_friendship(p_friendship);  -- Best Friend expiry
  end if;
  v_girl := v_uid = f.girl_id;
  v_partner := case when v_girl then f.boy_id else f.girl_id end;

  select count(*) filter (where girl_sent and boy_sent and day > v_today - 14),
         count(*) filter (where girl_sent and boy_sent and day > v_today - 30)
    into v_14, v_30 from public.friendship_days where friendship_id = p_friendship;

  -- Photo requests always concern the girl's photos (the boy asks).
  select * into v_pr from public.photo_requests where friendship_id = p_friendship order by created_at desc limit 1;
  select answer into v_mine from public.qotd_answers where friendship_id = p_friendship and day = v_today and user_id = v_uid;
  select answer into v_theirs from public.qotd_answers where friendship_id = p_friendship and day = v_today and user_id = v_partner;

  return jsonb_build_object(
    'friendship_id', f.id,
    'role', case when v_girl then 'girl' else 'boy' end,
    'status', f.status,
    'level', f.level,
    'level_name', public.level_name(f.level),
    'level_seen', case when v_girl then f.girl_level_seen else f.boy_level_seen end,
    'active_days', f.active_days,
    'days_to_voice', greatest(0, 3 - f.active_days),
    'days_to_close', greatest(0, 10 - v_14),
    'days_to_best', greatest(0, 20 - v_30),
    'can_voice', f.level >= 2,
    'can_share_contact', f.level >= 4,
    'me_revealed', case when v_girl then f.girl_revealed else f.boy_revealed end,
    'partner_revealed', case when v_girl then f.boy_revealed else f.girl_revealed end,
    'me_bf_confirm', case when v_girl then f.girl_bf_confirm else f.boy_bf_confirm end,
    'partner_bf_confirm', case when v_girl then f.boy_bf_confirm else f.girl_bf_confirm end,
    'partner', case when v_girl then public.boy_card(f.boy_id) else public.girl_card(f.girl_id) end,
    'media_open', f.level >= 3 or exists (select 1 from public.media_unlocks u where u.viewer_id = v_uid and u.owner_id = v_partner),
    'partner_viewed_my_media', exists (select 1 from public.media_unlocks u where u.viewer_id = v_partner and u.owner_id = v_uid),
    'coins', public.coin_balance(v_uid),
    'tags_given', case when v_girl then coalesce((select jsonb_agg(tag) from public.profile_tags t
                                                   where t.giver_id = v_uid and t.receiver_id = f.boy_id), '[]'::jsonb) end,
    'photo_request', case when v_pr.id is null then null else jsonb_build_object(
        'id', v_pr.id, 'status', v_pr.status, 'created_at', v_pr.created_at, 'responded_at', v_pr.responded_at,
        'cooldown_until', case when v_pr.status = 'declined' then v_pr.responded_at + interval '7 days' end) end,
    'qotd', jsonb_build_object(
        'question', public.qotd_text(v_today),
        'mine', v_mine,
        'theirs', case when v_mine is not null then v_theirs end,
        'partner_answered', v_theirs is not null)
  );
end;
$$;

-- Text or voice message (frames 19, 25b). Contact details are blocked below Level 4.
create function public.send_message(p_friendship uuid, p_body text default null, p_voice_path text default null, p_duration_ms integer default null)
returns public.messages
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  f public.friendships;
  v_girl boolean;
  v_blocked boolean := false;
  v_msg public.messages;
  v_old smallint;
begin
  select * into f from public.friendships where id = p_friendship for update;
  if f.id is null or v_uid not in (f.girl_id, f.boy_id) then raise exception 'NOT_FOUND'; end if;
  if f.status <> 'active' then raise exception 'CHAT_CLOSED'; end if;
  v_girl := v_uid = f.girl_id;

  if p_voice_path is not null then
    if f.level < 2 then raise exception 'VOICE_LOCKED'; end if;
    if split_part(p_voice_path, '/', 1) <> v_uid::text or split_part(p_voice_path, '/', 2) <> p_friendship::text
       or not public.storage_object_exists('chat-voice', p_voice_path) then
      raise exception 'MEDIA_NOT_UPLOADED';
    end if;
    insert into public.messages (friendship_id, sender_id, kind, voice_path, duration_ms)
    values (p_friendship, v_uid, 'voice', p_voice_path, least(greatest(coalesce(p_duration_ms, 0), 0), 120000))
    returning * into v_msg;
  else
    if p_body is null or char_length(pg_catalog.btrim(p_body)) = 0 then raise exception 'EMPTY_MESSAGE'; end if;
    if char_length(p_body) > 1000 then raise exception 'MESSAGE_TOO_LONG'; end if;
    v_blocked := f.level < 4 and public.has_contact_info(p_body);
    insert into public.messages (friendship_id, sender_id, kind, body, blocked)
    values (p_friendship, v_uid, 'text', case when v_blocked then null else pg_catalog.btrim(p_body) end, v_blocked)
    returning * into v_msg;
    if v_blocked then return v_msg; end if;  -- Blocked messages don't count towards active days.
  end if;

  insert into public.friendship_days (friendship_id, day, girl_sent, boy_sent)
  values (p_friendship, public.choosy_today(), v_girl, not v_girl)
  on conflict (friendship_id, day) do update
    set girl_sent = public.friendship_days.girl_sent or excluded.girl_sent,
        boy_sent = public.friendship_days.boy_sent or excluded.boy_sent;
  update public.friendships set last_message_at = now() where id = p_friendship;

  v_old := f.level;
  f := public.refresh_friendship(p_friendship);
  perform public.note_level_change(p_friendship, v_old, f.level);
  return v_msg;
end;
$$;

-- Question of the day (frames 19, 20, S6). Answers are revealed once both have answered.
create function public.answer_qotd(p_friendship uuid, p_answer text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  f public.friendships;
begin
  select * into f from public.friendships where id = p_friendship;
  if f.id is null or v_uid not in (f.girl_id, f.boy_id) then raise exception 'NOT_FOUND'; end if;
  if f.status <> 'active' then raise exception 'CHAT_CLOSED'; end if;
  if p_answer is null or char_length(pg_catalog.btrim(p_answer)) not between 1 and 200 then raise exception 'INVALID_ANSWER'; end if;
  if f.level < 4 and public.has_contact_info(p_answer) then raise exception 'CONTACT_INFO'; end if;
  insert into public.qotd_answers (friendship_id, day, user_id, answer)
  values (p_friendship, public.choosy_today(), v_uid, pg_catalog.btrim(p_answer))
  on conflict (friendship_id, day, user_id) do nothing;
  return public.chat_state(p_friendship);
end;
$$;

-- Level 2 → 3: both tap "Reveal" (frame 21).
create function public.reveal_photos(p_friendship uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  f public.friendships;
  v_old smallint;
begin
  select * into f from public.friendships where id = p_friendship for update;
  if f.id is null or v_uid not in (f.girl_id, f.boy_id) then raise exception 'NOT_FOUND'; end if;
  if f.status <> 'active' then raise exception 'CHAT_CLOSED'; end if;
  if f.level < 2 then raise exception 'LEVEL_TOO_LOW'; end if;
  v_old := f.level;
  update public.friendships
     set girl_revealed = girl_revealed or v_uid = girl_id,
         boy_revealed = boy_revealed or v_uid = boy_id
   where id = p_friendship;
  f := public.refresh_friendship(p_friendship);
  perform public.note_level_change(p_friendship, v_old, f.level);
  return public.chat_state(p_friendship);
end;
$$;

-- Level 4 → 5 needs both to confirm (frame 21).
create function public.confirm_best_friend(p_friendship uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  f public.friendships;
  v_old smallint;
begin
  select * into f from public.friendships where id = p_friendship for update;
  if f.id is null or v_uid not in (f.girl_id, f.boy_id) then raise exception 'NOT_FOUND'; end if;
  if f.level < 4 then raise exception 'LEVEL_TOO_LOW'; end if;
  v_old := f.level;
  update public.friendships
     set girl_bf_confirm = girl_bf_confirm or v_uid = girl_id,
         boy_bf_confirm = boy_bf_confirm or v_uid = boy_id
   where id = p_friendship;
  f := public.refresh_friendship(p_friendship);
  perform public.note_level_change(p_friendship, v_old, f.level);
  return public.chat_state(p_friendship);
end;
$$;

create function public.mark_level_seen(p_friendship uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.friendships
     set girl_level_seen = case when auth.uid() = girl_id then level else girl_level_seen end,
         boy_level_seen = case when auth.uid() = boy_id then level else boy_level_seen end
   where id = p_friendship and auth.uid() in (girl_id, boy_id);
$$;

-- Frame 31/32: the boy asks to see the girl's photo. One at a time; 7 days after a "not now".
create function public.request_photo(p_friendship uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  f public.friendships;
  v_last public.photo_requests;
begin
  select * into f from public.friendships where id = p_friendship for update;
  if f.id is null or v_uid <> f.boy_id then raise exception 'NOT_FOUND'; end if;
  if f.status <> 'active' then raise exception 'CHAT_CLOSED'; end if;
  if f.level >= 3 then raise exception 'ALREADY_OPEN'; end if;
  select * into v_last from public.photo_requests where friendship_id = p_friendship order by created_at desc limit 1;
  if v_last.status = 'pending' then raise exception 'REQUEST_PENDING'; end if;
  if v_last.status in ('photo', 'photo_video') then raise exception 'ALREADY_APPROVED'; end if;
  if v_last.status = 'declined' and v_last.responded_at > now() - interval '7 days' then raise exception 'COOLDOWN'; end if;
  insert into public.photo_requests (friendship_id, requester_id, owner_id) values (p_friendship, v_uid, f.girl_id);
  return public.chat_state(p_friendship);
end;
$$;

-- Frame 24: Photo only / Photo + video / Not now.
create function public.respond_photo_request(p_request uuid, p_answer public.photo_request_status)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  r public.photo_requests;
begin
  if p_answer = 'pending' then raise exception 'INVALID_ANSWER'; end if;
  select * into r from public.photo_requests where id = p_request for update;
  if r.id is null or r.owner_id <> v_uid then raise exception 'NOT_FOUND'; end if;
  if r.status <> 'pending' then raise exception 'ALREADY_ANSWERED'; end if;
  update public.photo_requests set status = p_answer, responded_at = now() where id = p_request;
  insert into public.messages (friendship_id, sender_id, kind, body, visible_to)
  select r.friendship_id, null, 'system',
         case p_answer when 'declined' then (select first_name from public.profiles where id = v_uid) || ' said not now'
              when 'photo_video' then (select first_name from public.profiles where id = v_uid) || ' said yes to her photo and video'
              else (select first_name from public.profiles where id = v_uid) || ' said yes to her photo' end,
         r.requester_id;
  return public.chat_state(r.friendship_id);
end;
$$;

-- Frame 22: see the partner's photos (and video) now for 25 coins instead of waiting for Level 3.
-- A girl can unlock a boy who opted in; a boy can unlock a girl only after her yes.
create function public.unlock_media(p_friendship uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  f public.friendships;
  v_girl boolean;
  v_owner uuid;
  v_video boolean;
  v_pr public.photo_requests;
  v_id uuid := gen_random_uuid();
  v_name text;
begin
  select * into f from public.friendships where id = p_friendship for update;
  if f.id is null or v_uid not in (f.girl_id, f.boy_id) then raise exception 'NOT_FOUND'; end if;
  if f.status <> 'active' then raise exception 'CHAT_CLOSED'; end if;
  if f.level >= 3 then raise exception 'ALREADY_OPEN'; end if;
  v_girl := v_uid = f.girl_id;
  v_owner := case when v_girl then f.boy_id else f.girl_id end;
  if exists (select 1 from public.media_unlocks where viewer_id = v_uid and owner_id = v_owner) then raise exception 'ALREADY_OPEN'; end if;

  if v_girl then
    if not (select allow_paid_unlock from public.profiles where id = v_owner) then raise exception 'NOT_ALLOWED'; end if;
    v_video := true;
  else
    select * into v_pr from public.photo_requests where friendship_id = p_friendship order by created_at desc limit 1;
    if v_pr.status is distinct from 'photo' and v_pr.status is distinct from 'photo_video' then raise exception 'NEEDS_HER_YES'; end if;
    v_video := v_pr.status = 'photo_video';
  end if;

  perform public.spend_coins(v_uid, 25, 'unlock_media', v_id);
  insert into public.media_unlocks (id, viewer_id, owner_id, friendship_id, includes_video, coins)
  values (v_id, v_uid, v_owner, p_friendship, v_video, 25);
  select first_name into v_name from public.profiles where id = v_uid;
  insert into public.messages (friendship_id, sender_id, kind, body, visible_to)
  values (p_friendship, null, 'system',
          coalesce(v_name, 'They') || case when v_video then ' viewed your photos and video' else ' viewed your photo' end,
          v_owner);
  return public.chat_state(p_friendship);
end;
$$;

-- Partner's media for the unlock sheet and viewer (frames 22, 23). Paths only; storage RLS decides.
create function public.partner_media(p_friendship uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  f public.friendships;
  v_owner uuid;
begin
  select * into f from public.friendships where id = p_friendship;
  if f.id is null or v_uid not in (f.girl_id, f.boy_id) then raise exception 'NOT_FOUND'; end if;
  v_owner := case when v_uid = f.girl_id then f.boy_id else f.girl_id end;
  return jsonb_build_object(
    'photos', coalesce((select jsonb_agg(jsonb_build_object('path', m.storage_path, 'blur_path', m.blur_path) order by m.position, m.created_at)
                          from public.profile_media m where m.user_id = v_owner and m.kind = 'photo'), '[]'::jsonb),
    'video', coalesce(
      (select jsonb_build_object('path', v.storage_path, 'duration_ms', v.duration_ms)
         from public.video_intros v where v.user_id = v_owner order by v.created_at desc limit 1),
      (select jsonb_build_object('path', m.storage_path, 'duration_ms', null)
         from public.profile_media m where m.user_id = v_owner and m.kind = 'video' limit 1))
  );
end;
$$;

-- Frame 26: positive tags for a boy, from Level 3. Replaces the girl's earlier tags for him.
create function public.give_tags(p_friendship uuid, p_tags text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  f public.friendships;
begin
  select * into f from public.friendships where id = p_friendship;
  if f.id is null or v_uid <> f.girl_id then raise exception 'NOT_FOUND'; end if;
  if f.level < 3 then raise exception 'LEVEL_TOO_LOW'; end if;
  delete from public.profile_tags where giver_id = v_uid and receiver_id = f.boy_id;
  insert into public.profile_tags (giver_id, receiver_id, tag)
  select v_uid, f.boy_id, t from unnest(coalesce(p_tags, '{}')) t
  on conflict do nothing;
end;
$$;

-- Frames 27, 34d, S10, S11: freezes the chat and hides the reported profile until review.
create function public.report_user(p_friendship uuid, p_reason public.report_reason, p_details text default null, p_block boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  f public.friendships;
  v_other uuid;
begin
  select * into f from public.friendships where id = p_friendship for update;
  if f.id is null or v_uid not in (f.girl_id, f.boy_id) then raise exception 'NOT_FOUND'; end if;
  v_other := case when v_uid = f.girl_id then f.boy_id else f.girl_id end;
  insert into public.reports (reporter_id, reported_id, friendship_id, reason, details, also_block)
  values (v_uid, v_other, p_friendship, p_reason, nullif(pg_catalog.btrim(coalesce(p_details, '')), ''), coalesce(p_block, false));
  update public.friendships
     set status = case when p_block then 'ended'::public.friendship_status else 'frozen'::public.friendship_status end,
         ended_at = case when p_block then now() else ended_at end
   where id = p_friendship;
  update public.profiles set hidden_for_review = true where id = v_other;
  if p_block then
    insert into public.blocks (blocker_id, blocked_id) values (v_uid, v_other) on conflict do nothing;
  end if;
end;
$$;

create function public.block_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or p_user = v_uid then raise exception 'INVALID_USER'; end if;
  insert into public.blocks (blocker_id, blocked_id) values (v_uid, p_user) on conflict do nothing;
  update public.friendships set status = 'ended', ended_at = now()
   where (girl_id = v_uid and boy_id = p_user) or (boy_id = v_uid and girl_id = p_user);
  update public.friend_requests set status = 'cancelled', responded_at = now()
   where status = 'pending' and ((girl_id = v_uid and boy_id = p_user) or (boy_id = v_uid and girl_id = p_user));
  update public.questions set status = 'declined', answered_at = now()
   where status = 'pending' and ((girl_id = v_uid and boy_id = p_user) or (boy_id = v_uid and girl_id = p_user));
end;
$$;

create function public.unblock_user(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = p_user;
$$;

-- Frame 17 "Blocked list".
create function public.my_blocks()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'first_name', p.first_name, 'blocked_at', b.created_at)
                            order by b.created_at desc), '[]'::jsonb)
    from public.blocks b join public.profiles p on p.id = b.blocked_id
   where b.blocker_id = auth.uid();
$$;

-- My profile header (frames 17, 34): trust badges and the words girls gave.
create function public.my_profile_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'trusted', (select count(distinct giver_id) from public.profile_tags where receiver_id = auth.uid()) >= 2,
    'girl_tags', coalesce((select jsonb_agg(public.tag_label(tag) order by n desc, tag)
                             from (select tag, count(*) n from public.profile_tags where receiver_id = auth.uid() group by tag) x), '[]'::jsonb),
    'views_7d', (select count(distinct girl_id) from public.profile_events where boy_id = auth.uid() and kind = 'view' and day > public.choosy_today() - 7),
    'plays_7d', (select count(distinct girl_id) from public.profile_events where boy_id = auth.uid() and kind = 'voice_play' and day > public.choosy_today() - 7),
    'requests_7d', (select count(*) from public.friend_requests where boy_id = auth.uid() and created_at > now() - interval '7 days')
  );
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.is_blocked_between(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.boy_open_slots_used(uuid) from public, anon, authenticated;
revoke execute on function public.age_years(date) from public, anon, authenticated;
revoke execute on function public.boy_is_live(uuid) from public, anon, authenticated;
revoke execute on function public.tag_label(text) from public, anon, authenticated;
revoke execute on function public.boy_card(uuid) from public, anon, authenticated;
revoke execute on function public.girl_card(uuid) from public, anon, authenticated;
revoke execute on function public.girl_limits(uuid) from public, anon, authenticated;
revoke execute on function public.has_contact_info(text) from public, anon, authenticated;
revoke execute on function public.qotd_text(date) from public, anon, authenticated;
revoke execute on function public.level_name(smallint) from public, anon, authenticated;
revoke execute on function public.refresh_friendship(uuid) from public, anon, authenticated;
revoke execute on function public.note_level_change(uuid, smallint, smallint) from public, anon, authenticated;
-- Called by the storage policy as the requesting user.
revoke execute on function public.can_read_object(text, text) from public, anon;
grant execute on function public.can_read_object(text, text) to authenticated;

revoke execute on function public.discover_status() from public, anon;
revoke execute on function public.discover_feed(text, text, boolean, integer) from public, anon;
revoke execute on function public.view_boy(uuid) from public, anon;
revoke execute on function public.record_voice_play(uuid) from public, anon;
revoke execute on function public.send_question(uuid, text) from public, anon;
revoke execute on function public.send_friend_request(uuid, boolean) from public, anon;
revoke execute on function public.boy_inbox() from public, anon;
revoke execute on function public.answer_question(uuid, text, integer) from public, anon;
revoke execute on function public.decline_question(uuid) from public, anon;
revoke execute on function public.respond_friend_request(uuid, boolean) from public, anon;
revoke execute on function public.my_chats() from public, anon;
revoke execute on function public.dismiss_answer(uuid) from public, anon;
revoke execute on function public.chat_state(uuid) from public, anon;
revoke execute on function public.send_message(uuid, text, text, integer) from public, anon;
revoke execute on function public.answer_qotd(uuid, text) from public, anon;
revoke execute on function public.reveal_photos(uuid) from public, anon;
revoke execute on function public.confirm_best_friend(uuid) from public, anon;
revoke execute on function public.mark_level_seen(uuid) from public, anon;
revoke execute on function public.request_photo(uuid) from public, anon;
revoke execute on function public.respond_photo_request(uuid, public.photo_request_status) from public, anon;
revoke execute on function public.unlock_media(uuid) from public, anon;
revoke execute on function public.partner_media(uuid) from public, anon;
revoke execute on function public.give_tags(uuid, text[]) from public, anon;
revoke execute on function public.report_user(uuid, public.report_reason, text, boolean) from public, anon;
revoke execute on function public.block_user(uuid) from public, anon;
revoke execute on function public.unblock_user(uuid) from public, anon;
revoke execute on function public.my_blocks() from public, anon;
revoke execute on function public.my_profile_stats() from public, anon;

grant execute on function public.discover_status() to authenticated;
grant execute on function public.discover_feed(text, text, boolean, integer) to authenticated;
grant execute on function public.view_boy(uuid) to authenticated;
grant execute on function public.record_voice_play(uuid) to authenticated;
grant execute on function public.send_question(uuid, text) to authenticated;
grant execute on function public.send_friend_request(uuid, boolean) to authenticated;
grant execute on function public.boy_inbox() to authenticated;
grant execute on function public.answer_question(uuid, text, integer) to authenticated;
grant execute on function public.decline_question(uuid) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.my_chats() to authenticated;
grant execute on function public.dismiss_answer(uuid) to authenticated;
grant execute on function public.chat_state(uuid) to authenticated;
grant execute on function public.send_message(uuid, text, text, integer) to authenticated;
grant execute on function public.answer_qotd(uuid, text) to authenticated;
grant execute on function public.reveal_photos(uuid) to authenticated;
grant execute on function public.confirm_best_friend(uuid) to authenticated;
grant execute on function public.mark_level_seen(uuid) to authenticated;
grant execute on function public.request_photo(uuid) to authenticated;
grant execute on function public.respond_photo_request(uuid, public.photo_request_status) to authenticated;
grant execute on function public.unlock_media(uuid) to authenticated;
grant execute on function public.partner_media(uuid) to authenticated;
grant execute on function public.give_tags(uuid, text[]) to authenticated;
grant execute on function public.report_user(uuid, public.report_reason, text, boolean) to authenticated;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;
grant execute on function public.my_blocks() to authenticated;
grant execute on function public.my_profile_stats() to authenticated;
