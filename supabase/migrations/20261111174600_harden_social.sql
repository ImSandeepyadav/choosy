-- Hardening after the social RLS test (supabase/tests/social_rls.sql):
-- 1. A blocked or ended chat can never be reopened by a report or a dismissed report.
-- 2. Every chat action refuses when the pair is blocked or the chat isn't active.
-- 3. Clear photos and videos open only while the chat is active (not frozen or ended).
-- 4. Voice intros are playable only while the boy is live (or by his chat partner).
-- 5. Waitlist admission takes a per-city lock so two reviews can't over-admit.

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

create or replace function public.admin_resolve_report(p_report uuid, p_action text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.reports;
begin
  perform public.require_admin();
  select * into r from public.reports where id = p_report for update;
  if r.id is null then raise exception 'NOT_FOUND'; end if;
  if p_action = 'ban' then
    update public.profiles set is_banned = true, hidden_for_review = true where id = r.reported_id;
    update public.friendships set status = 'ended', ended_at = now()
     where status <> 'ended' and r.reported_id in (girl_id, boy_id);
    update public.reports set status = 'actioned', reviewed_at = now(), reviewer_note = p_note
     where reported_id = r.reported_id and status = 'open';
  elsif p_action = 'dismiss' then
    update public.reports set status = 'dismissed', reviewed_at = now(), reviewer_note = p_note where id = p_report;
    if not exists (select 1 from public.reports where reported_id = r.reported_id and status = 'open') then
      update public.profiles set hidden_for_review = false where id = r.reported_id;
    end if;
    update public.friendships set status = 'active'
     where id = r.friendship_id and status = 'frozen' and not public.is_blocked_between(girl_id, boy_id);
  else
    raise exception 'UNKNOWN_ACTION';
  end if;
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

create or replace function public.answer_qotd(p_friendship uuid, p_answer text)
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
  if public.is_blocked_between(f.girl_id, f.boy_id) then raise exception 'CHAT_CLOSED'; end if;
  if p_answer is null or char_length(pg_catalog.btrim(p_answer)) not between 1 and 200 then raise exception 'INVALID_ANSWER'; end if;
  if f.level < 4 and public.has_contact_info(p_answer) then raise exception 'CONTACT_INFO'; end if;
  insert into public.qotd_answers (friendship_id, day, user_id, answer)
  values (p_friendship, public.choosy_today(), v_uid, pg_catalog.btrim(p_answer))
  on conflict (friendship_id, day, user_id) do nothing;
  return public.chat_state(p_friendship);
end;
$$;

create or replace function public.reveal_photos(p_friendship uuid)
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
  if public.is_blocked_between(f.girl_id, f.boy_id) then raise exception 'CHAT_CLOSED'; end if;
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

create or replace function public.request_photo(p_friendship uuid)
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
  if public.is_blocked_between(f.girl_id, f.boy_id) then raise exception 'CHAT_CLOSED'; end if;
  if f.level >= 3 then raise exception 'ALREADY_OPEN'; end if;
  select * into v_last from public.photo_requests where friendship_id = p_friendship order by created_at desc limit 1;
  if v_last.status = 'pending' then raise exception 'REQUEST_PENDING'; end if;
  if v_last.status in ('photo', 'photo_video') then raise exception 'ALREADY_APPROVED'; end if;
  if v_last.status = 'declined' and v_last.responded_at > now() - interval '7 days' then raise exception 'COOLDOWN'; end if;
  insert into public.photo_requests (friendship_id, requester_id, owner_id) values (p_friendship, v_uid, f.girl_id);
  return public.chat_state(p_friendship);
end;
$$;

create or replace function public.unlock_media(p_friendship uuid)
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
  if public.is_blocked_between(f.girl_id, f.boy_id) then raise exception 'CHAT_CLOSED'; end if;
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

create or replace function public.give_tags(p_friendship uuid, p_tags text[])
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
  if f.status <> 'active' then raise exception 'CHAT_CLOSED'; end if;
  if public.is_blocked_between(f.girl_id, f.boy_id) then raise exception 'CHAT_CLOSED'; end if;
  delete from public.profile_tags where giver_id = v_uid and receiver_id = f.boy_id;
  insert into public.profile_tags (giver_id, receiver_id, tag)
  select v_uid, f.boy_id, t from unnest(coalesce(p_tags, '{}')) t
  on conflict do nothing;
end;
$$;

create or replace function public.confirm_best_friend(p_friendship uuid)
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
  if f.status <> 'active' then raise exception 'CHAT_CLOSED'; end if;
  if public.is_blocked_between(f.girl_id, f.boy_id) then raise exception 'CHAT_CLOSED'; end if;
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

create or replace function public.respond_photo_request(p_request uuid, p_answer public.photo_request_status)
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
  if not exists (select 1 from public.friendships x where x.id = r.friendship_id and x.status = 'active'
                   and not public.is_blocked_between(x.girl_id, x.boy_id)) then
    raise exception 'CHAT_CLOSED';
  end if;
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

create or replace function public.can_read_object(p_bucket text, p_name text)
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
       and ((v_me.role = 'girl' and public.boy_is_live(v_owner))
            or exists (select 1 from public.friendships x
                        where x.boy_id = v_owner and x.girl_id = v_uid and x.status = 'active'));
  elsif p_bucket = 'voice-replies' then
    return exists (select 1 from public.questions q where q.answer_path = p_name and q.girl_id = v_uid);
  elsif p_bucket = 'chat-voice' then
    return exists (select 1 from public.messages m join public.friendships x on x.id = m.friendship_id
                    where m.voice_path = p_name and v_uid in (x.girl_id, x.boy_id));
  elsif p_bucket = 'profile-media' then
    select case when exists (select 1 from public.profile_media pm where pm.storage_path = p_name and pm.kind = 'photo')
                then 'photo' else 'video' end into v_kind;
    -- Clear media only while the chat is active: frozen (reported) or ended chats close it again.
    select * into f from public.friendships
     where status = 'active' and ((girl_id = v_uid and boy_id = v_owner) or (boy_id = v_uid and girl_id = v_owner));
    if f.id is null then return false; end if;
    if f.level >= 3 then return true; end if;
    return exists (select 1 from public.media_unlocks u
                    where u.viewer_id = v_uid and u.owner_id = v_owner
                      and (v_kind = 'photo' or u.includes_video));
  end if;
  return false;
end;
$$;

create or replace function public.admit_waitlisted(p_city text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room integer;
  v_count integer;
begin
  if p_city is null then return 0; end if;
  -- One admission run per city at a time.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('choosy-admit:' || p_city));
  select 3 * count(*) filter (where role = 'girl' and verification_status = 'approved' and not is_banned)
         - count(*) filter (where role = 'boy' and waitlist_status = 'admitted')
    into v_room
    from public.profiles where city = p_city;
  if v_room <= 0 then return 0; end if;

  with next_in as (
    select id from public.profiles
     where city = p_city and role = 'boy' and waitlist_status = 'waiting' and onboarding_step = 'done'
       and verification_status = 'approved' and not is_banned
     order by onboarded_at
     limit v_room
  )
  update public.profiles p set waitlist_status = 'admitted', admitted_at = now()
    from next_in where p.id = next_in.id;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
