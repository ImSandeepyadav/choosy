-- Ban enforcement and a one-way account deletion (findings from account_safety_rls):
-- 1. A banned user, or one whose account deletion has started, can't write anything:
--    a trigger on every table users act on refuses their own writes (BANNED / ACCOUNT_CLOSING).
--    Foreign-key cascades during account deletion run deeper and are let through.
-- 2. Starting account deletion is a commitment: chats end, the profile is hidden and the
--    account stays locked until deleted. Evidence files can only be deleted in that state,
--    so deleting them no longer leaves a working account behind.
-- 3. Discover refuses banned and closing users.
-- 4. Invites: an invitee approved before their inviter is paid at the inviter's approval too.

-- ---------------------------------------------------------------------------
-- 1. Actor guard
-- ---------------------------------------------------------------------------
create function public.guard_actor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_banned boolean;
  v_closing boolean;
begin
  -- Only the signed-in user's own writes. Admin and system calls have another (or no) uid;
  -- cascades from deleting the account fire inside other triggers.
  if auth.uid() is null
     or pg_catalog.pg_trigger_depth() > 1
     or coalesce(pg_catalog.current_setting('choosy.closing_account', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  select is_banned, deleting_at is not null into v_banned, v_closing from public.profiles where id = auth.uid();
  if v_banned then raise exception 'BANNED'; end if;
  if v_closing then raise exception 'ACCOUNT_CLOSING'; end if;
  return coalesce(new, old);
end;
$$;
revoke execute on function public.guard_actor() from public, anon, authenticated;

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
    execute format(
      'create trigger %I before insert or update on public.%I for each row execute function public.guard_actor()',
      t || '_guard_actor', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. One-way account deletion
-- ---------------------------------------------------------------------------
create or replace function public.begin_account_deletion()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  -- Works for banned users too (Play requires deletion for everyone).
  perform pg_catalog.set_config('choosy.closing_account', 'on', true);
  update public.friendships
     set status = 'ended', ended_at = coalesce(ended_at, now())
   where status <> 'ended' and v_uid in (girl_id, boy_id);
  update public.profiles
     set deleting_at = coalesce(deleting_at, now()), hidden_for_review = true
   where id = v_uid;
  perform pg_catalog.set_config('choosy.closing_account', 'off', true);
end;
$$;

-- Once deletion has started the account never reopens, so the window doesn't expire.
create or replace function public.deletion_window_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and deleting_at is not null);
$$;

-- ---------------------------------------------------------------------------
-- 3. Discover
-- ---------------------------------------------------------------------------
create or replace function public.discover_feed(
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
  if v_me.is_banned then raise exception 'BANNED'; end if;
  if v_me.deleting_at is not null then raise exception 'ACCOUNT_CLOSING'; end if;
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

-- ---------------------------------------------------------------------------
-- 4. Invites: pay both sides when the second of the pair is verified
-- ---------------------------------------------------------------------------
create or replace function public.apply_review(p_user uuid, p_approve boolean, p_admit boolean, p_reason text)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.review_status := case when p_approve then 'approved' else 'rejected' end;
  v_profile public.profiles;
  v_inviter public.profiles;
  v_invitee uuid;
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
                            else admitted_at end,
         -- An admin approving a returning reported user lifts the review hold, unless new reports are open.
         hidden_for_review = case when p_approve and not is_banned and deleting_at is null
                                   and not exists (select 1 from public.reports where reported_id = p_user and status = 'open')
                                  then false else hidden_for_review end
   where id = p_user
  returning * into v_profile;

  if p_approve and v_profile.verification_status = 'approved' and not v_profile.is_banned then
    perform public.grant_coins(p_user, 30, 'welcome');
    -- Invite bonus, once per pair and side (coin_ledger_invite_once). The invitee is paid at
    -- their approval; the inviter once verified too. Whoever is approved second settles both.
    select * into v_inviter from public.profiles where id = v_profile.invited_by;
    if v_inviter.id is not null and not v_inviter.is_banned then
      perform public.grant_coins(p_user, 50, 'invite', v_inviter.id);
      if v_inviter.verification_status = 'approved' then
        perform public.grant_coins(v_inviter.id, 50, 'invite', p_user);
      end if;
    end if;
    for v_invitee in
      select id from public.profiles where invited_by = p_user and verification_status = 'approved' and not is_banned
    loop
      perform public.grant_coins(p_user, 50, 'invite', v_invitee);
      perform public.grant_coins(v_invitee, 50, 'invite', p_user);
    end loop;
  end if;
  return v_profile;
end;
$$;
