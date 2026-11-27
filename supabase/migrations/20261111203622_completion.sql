-- Completion pass (everything that doesn't need an outside account):
-- account deletion, review details for retakes, invite codes, unread counts, languages,
-- Plus multi-intro voices, message and report rate limits.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column languages text[] not null default '{}',
  add column invite_code text unique,
  add column invited_by uuid references public.profiles (id) on delete set null,
  add constraint profiles_languages_check check (languages <@ array['hindi', 'english', 'punjabi']::text[]);

alter table public.friendships
  add column girl_last_read_at timestamptz not null default now(),
  add column boy_last_read_at timestamptz not null default now();

-- Invite coins once per invitee for each side.
create unique index coin_ledger_invite_once on public.coin_ledger (user_id, ref_id) where reason = 'invite';

-- ---------------------------------------------------------------------------
-- Storage: owners may delete everything in their own folders (account deletion).
-- ---------------------------------------------------------------------------
drop policy choosy_media_delete_own on storage.objects;
create policy choosy_media_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('verification', 'profile-media', 'voice-intros', 'profile-blur', 'voice-replies', 'chat-voice')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Deletes the signed-in account and, through foreign keys, every row about it.
-- The app removes the user's stored files first (owners may delete their own folders).
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  delete from auth.users where id = v_uid;
end;
$$;

-- Review status and rejection reasons for the signed-in user (retake flow).
create function public.my_review_details()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'selfie', (select jsonb_build_object('status', status, 'reason', reject_reason)
                 from public.verification_submissions where user_id = auth.uid()),
    'voice', (select jsonb_build_object('status', status, 'reason', reject_reason)
                from public.voice_intros where user_id = auth.uid() order by created_at desc limit 1),
    'video', (select jsonb_build_object('status', status, 'reason', reject_reason)
                from public.video_intros where user_id = auth.uid() order by created_at desc limit 1)
  );
$$;

-- Invite codes (frame 15 "Earn free coins"): 50 coins each once the invited person is verified.
create function public.my_invite()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select invite_code into v_code from public.profiles where id = v_uid;
  while v_code is null loop
    v_code := (select string_agg(substr(v_alphabet, 1 + floor(random() * 32)::int, 1), '')
                 from generate_series(1, 6));
    begin
      update public.profiles set invite_code = v_code where id = v_uid;
    exception when unique_violation then
      v_code := null;
    end;
  end loop;
  return jsonb_build_object(
    'code', v_code,
    'invited_by', (select p.first_name from public.profiles me join public.profiles p on p.id = me.invited_by where me.id = v_uid),
    'can_redeem', (select invited_by is null and verification_status <> 'approved' from public.profiles where id = v_uid),
    'friends_verified', (select count(*) from public.profiles where invited_by = v_uid and verification_status = 'approved')
  );
end;
$$;

create function public.redeem_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.profiles;
  v_inviter uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_me from public.profiles where id = v_uid for update;
  if v_me.invited_by is not null then raise exception 'ALREADY_INVITED'; end if;
  if v_me.verification_status = 'approved' then raise exception 'TOO_LATE_FOR_INVITE'; end if;
  select id into v_inviter from public.profiles
   where invite_code = upper(pg_catalog.btrim(coalesce(p_code, ''))) and not is_banned;
  if v_inviter is null then raise exception 'INVALID_INVITE'; end if;
  if v_inviter = v_uid then raise exception 'INVALID_INVITE'; end if;
  update public.profiles set invited_by = v_inviter where id = v_uid;
  return public.my_invite();
end;
$$;

create or replace function public.apply_review(p_user uuid, p_approve boolean, p_admit boolean, p_reason text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.review_status := case when p_approve then 'approved' else 'rejected' end;
  v_profile public.profiles;
begin
  update public.verification_submissions
     set status = v_status, reject_reason = p_reason, reviewed_at = now()
   where user_id = p_user;
  update public.voice_intros
     set status = v_status, reject_reason = p_reason, reviewed_at = now()
   where id = (select id from public.voice_intros where user_id = p_user order by created_at desc limit 1);
  update public.video_intros
     set status = v_status, reject_reason = p_reason, reviewed_at = now()
   where id = (select id from public.video_intros where user_id = p_user order by created_at desc limit 1);

  update public.profiles
     set verification_status = case when exists (select 1 from public.verification_submissions where user_id = p_user)
                                    then v_status::text::public.verification_status
                                    else verification_status end,
         waitlist_status = case when role = 'boy' and p_approve and p_admit then 'admitted'::public.waitlist_status
                                else waitlist_status end,
         admitted_at = case when role = 'boy' and p_approve and p_admit then coalesce(admitted_at, now())
                            else admitted_at end
   where id = p_user
  returning * into v_profile;

  if p_approve and v_profile.verification_status = 'approved' then
    perform public.grant_coins(p_user, 30, 'welcome');
    -- Invite bonus for both, once (coin_ledger_invite_once).
    if v_profile.invited_by is not null
       and exists (select 1 from public.profiles where id = v_profile.invited_by and not is_banned) then
      perform public.grant_coins(p_user, 50, 'invite', v_profile.invited_by);
      perform public.grant_coins(v_profile.invited_by, 50, 'invite', p_user);
    end if;
  end if;
  return v_profile;
end;
$$;

-- Unread messages (Chats tab badge).
create function public.mark_chat_read(p_friendship uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.friendships
     set girl_last_read_at = case when auth.uid() = girl_id then now() else girl_last_read_at end,
         boy_last_read_at = case when auth.uid() = boy_id then now() else boy_last_read_at end
   where id = p_friendship and auth.uid() in (girl_id, boy_id);
$$;

create function public.unread_in(p_friendship uuid, p_user uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.messages m join public.friendships f on f.id = m.friendship_id
   where m.friendship_id = p_friendship
     and m.created_at > case when p_user = f.girl_id then f.girl_last_read_at else f.boy_last_read_at end
     and ((m.kind <> 'system' and m.sender_id is distinct from p_user) or m.visible_to = p_user);
$$;

create function public.my_unread_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(public.unread_in(f.id, auth.uid())), 0)::integer
    from public.friendships f
   where auth.uid() in (f.girl_id, f.boy_id) and f.status = 'active';
$$;

create or replace function public.my_chats()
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
               'unread', public.unread_in(f.id, v_uid),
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

create or replace function public.send_message(p_friendship uuid, p_body text default null, p_voice_path text default null, p_duration_ms integer default null)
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
  if public.is_blocked_between(f.girl_id, f.boy_id) then raise exception 'CHAT_CLOSED'; end if;
  v_girl := v_uid = f.girl_id;
  -- Spam guard: at most 20 messages a minute.
  if (select count(*) from public.messages where sender_id = v_uid and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'SLOW_DOWN';
  end if;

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

create or replace function public.report_user(p_friendship uuid, p_reason public.report_reason, p_details text default null, p_block boolean default false)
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
  if (select count(*) from public.reports where reporter_id = v_uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'SLOW_DOWN';
  end if;
  v_other := case when v_uid = f.girl_id then f.boy_id else f.girl_id end;
  insert into public.reports (reporter_id, reported_id, friendship_id, reason, details, also_block)
  values (v_uid, v_other, p_friendship, p_reason, nullif(pg_catalog.btrim(coalesce(p_details, '')), ''), coalesce(p_block, false));
  -- Never revive an ended chat.
  update public.friendships
     set status = case when p_block or status = 'ended' then 'ended'::public.friendship_status
                       else 'frozen'::public.friendship_status end,
         ended_at = case when p_block then coalesce(ended_at, now()) else ended_at end
   where id = p_friendship;
  update public.profiles set hidden_for_review = true where id = v_other;
  if p_block then
    insert into public.blocks (blocker_id, blocked_id) values (v_uid, v_other) on conflict do nothing;
  end if;
end;
$$;

create or replace function public.boy_card(p_boy uuid)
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
    'languages', p.languages,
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
    -- Plus: up to 3 approved intros on different questions; otherwise the latest one.
    'voices', coalesce((
      select jsonb_agg(jsonb_build_object('path', v.storage_path, 'question', v.question, 'duration_ms', v.duration_ms)
                       order by v.created_at desc)
        from (select * from (
                select distinct on (vi.question) vi.storage_path, vi.question, vi.duration_ms, vi.created_at
                  from public.voice_intros vi
                 where vi.user_id = p.id and vi.status = 'approved'
                 order by vi.question, vi.created_at desc) d
               order by d.created_at desc
               limit case when public.has_plan(p.id, 'plus') then 3 else 1 end) v), '[]'::jsonb),
    'blur_path', (select m.blur_path from public.profile_media m
                   where m.user_id = p.id and m.kind = 'photo' order by m.position, m.created_at limit 1),
    'photo_count', (select count(*) from public.profile_media m where m.user_id = p.id and m.kind = 'photo')
  )
  from public.profiles p where p.id = p_boy;
$$;

drop function public.save_profile(text, date, text, text, text[], boolean);
create function public.save_profile(
  p_first_name text,
  p_birth_date date,
  p_area text,
  p_city text,
  p_tags text[],
  p_allow_paid_unlock boolean default true,
  p_languages text[] default null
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
         languages = coalesce(p_languages, languages),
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
revoke execute on function public.save_profile(text, date, text, text, text[], boolean, text[]) from public, anon;
grant execute on function public.save_profile(text, date, text, text, text[], boolean, text[]) to authenticated;

drop function public.discover_feed(text, text, boolean, integer);
create function public.discover_feed(
  p_purpose text default null,
  p_city text default null,
  p_trusted_only boolean default false,
  p_limit integer default 30,
  p_languages text[] default null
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
           and (coalesce(cardinality(p_languages), 0) = 0 or p.languages && p_languages)
           and (not v_trusted or (select count(distinct giver_id) from public.profile_tags t where t.receiver_id = p.id) >= 2)
         order by 2 desc, 3 desc, 4
         limit greatest(1, least(p_limit, 50))
      ) feed
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.discover_feed(text, text, boolean, integer, text[]) from public, anon;
grant execute on function public.discover_feed(text, text, boolean, integer, text[]) to authenticated;

revoke execute on function public.delete_my_account() from public, anon;
revoke execute on function public.my_review_details() from public, anon;
revoke execute on function public.my_invite() from public, anon;
revoke execute on function public.redeem_invite(text) from public, anon;
revoke execute on function public.mark_chat_read(uuid) from public, anon;
revoke execute on function public.my_unread_count() from public, anon;
revoke execute on function public.unread_in(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_my_account() to authenticated;
grant execute on function public.my_review_details() to authenticated;
grant execute on function public.my_invite() to authenticated;
grant execute on function public.redeem_invite(text) to authenticated;
grant execute on function public.mark_chat_read(uuid) to authenticated;
grant execute on function public.my_unread_count() to authenticated;
