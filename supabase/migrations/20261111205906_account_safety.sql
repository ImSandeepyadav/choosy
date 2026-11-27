-- Account safety follow-ups from the completion test pass:
-- 1. Indexes for the rate limits and account deletion.
-- 2. Ban evasion: deleting a banned or reported account keeps a one-way hash of the sign-in
--    email, so signing up again with it is banned (or held for review) automatically.
-- 3. Evidence: verification, voice replies and chat voice can only be deleted by their owner
--    inside a one-hour account deletion window, not at any time.
-- 4. Unread: the tab total matches the chat list; read markers use the newest message seen.
-- 5. Invites: the inviter's 50 coins wait until the inviter is verified too.

-- ---------------------------------------------------------------------------
-- 1. Indexes
-- ---------------------------------------------------------------------------
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);
create index if not exists messages_visible_to_idx on public.messages (visible_to) where visible_to is not null;
create index if not exists reports_reporter_idx on public.reports (reporter_id, created_at desc);
create index if not exists reports_reported_idx on public.reports (reported_id);
create index if not exists profiles_invited_by_idx on public.profiles (invited_by) where invited_by is not null;

-- ---------------------------------------------------------------------------
-- 2. Ban evasion
-- ---------------------------------------------------------------------------
create table public.restricted_identities (
  email_hash text primary key,
  kind text not null check (kind in ('banned', 'reported')),
  created_at timestamptz not null default now()
);
comment on table public.restricted_identities is
  'SHA-256 of the sign-in email of accounts deleted while banned or reported. No other data is kept.';
alter table public.restricted_identities enable row level security;
revoke all on public.restricted_identities from public, anon, authenticated;

create function public.email_hash(p_email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when p_email is null then null
              else pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(lower(pg_catalog.btrim(p_email)), 'UTF8')), 'hex') end;
$$;

-- New auth user -> empty profile row; returning banned/reported identities are flagged.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
begin
  select kind into v_kind from public.restricted_identities where email_hash = public.email_hash(new.email);
  insert into public.profiles (id, is_banned, hidden_for_review)
  values (new.id, coalesce(v_kind = 'banned', false), v_kind is not null);
  return new;
end;
$$;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_hash text;
  v_banned boolean;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select public.email_hash(email) into v_hash from auth.users where id = v_uid;
  select is_banned into v_banned from public.profiles where id = v_uid;
  if v_hash is not null then
    if v_banned then
      insert into public.restricted_identities (email_hash, kind) values (v_hash, 'banned')
      on conflict (email_hash) do update set kind = 'banned';
    elsif exists (select 1 from public.reports where reported_id = v_uid and status = 'open') then
      insert into public.restricted_identities (email_hash, kind) values (v_hash, 'reported')
      on conflict (email_hash) do nothing;
    end if;
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Deletion window for evidence buckets
-- ---------------------------------------------------------------------------
alter table public.profiles add column deleting_at timestamptz;

create function public.begin_account_deletion()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED'; end if;
  update public.profiles set deleting_at = now() where id = auth.uid();
end;
$$;

create function public.deletion_window_open()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles
                  where id = auth.uid() and deleting_at > now() - interval '1 hour');
$$;

drop policy choosy_media_delete_own on storage.objects;
create policy choosy_media_delete_own on storage.objects
  for delete to authenticated
  using (
    (storage.foldername(name))[1] = (select auth.uid())::text
    and (
      bucket_id in ('profile-media', 'voice-intros', 'profile-blur')
      or (bucket_id in ('verification', 'voice-replies', 'chat-voice') and (select public.deletion_window_open()))
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Unread
-- ---------------------------------------------------------------------------
-- Same chats as my_chats lists (active and in review), so the tab total matches the list.
create or replace function public.my_unread_count()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(public.unread_in(f.id, auth.uid())), 0)::integer
    from public.friendships f
   where auth.uid() in (f.girl_id, f.boy_id) and f.status <> 'ended';
$$;

-- The marker moves to the newest message this transaction can see, not now(), so a message
-- committing at the same moment still shows as unread.
create or replace function public.mark_chat_read(p_friendship uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with newest as (select max(created_at) at from public.messages where friendship_id = p_friendship)
  update public.friendships f
     set girl_last_read_at = case when auth.uid() = f.girl_id then greatest(f.girl_last_read_at, n.at) else f.girl_last_read_at end,
         boy_last_read_at = case when auth.uid() = f.boy_id then greatest(f.boy_last_read_at, n.at) else f.boy_last_read_at end
    from newest n
   where f.id = p_friendship and auth.uid() in (f.girl_id, f.boy_id);
$$;

-- ---------------------------------------------------------------------------
-- 5. Invites, and clearing the review hold for returning reported users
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
         hidden_for_review = case when p_approve and not is_banned
                                   and not exists (select 1 from public.reports where reported_id = p_user and status = 'open')
                                  then false else hidden_for_review end
   where id = p_user
  returning * into v_profile;

  if p_approve and v_profile.verification_status = 'approved' and not v_profile.is_banned then
    perform public.grant_coins(p_user, 30, 'welcome');
    -- Invite bonus, once per pair (coin_ledger_invite_once). The invitee is paid now; the
    -- inviter only once verified too (paid here if already, otherwise at their own approval).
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
    end loop;
  end if;
  return v_profile;
end;
$$;

-- Admin queue: flag accounts that came back after deleting a banned or reported account.
create or replace function public.admin_queue()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'user_id', p.id,
             'role', p.role,
             'first_name', p.first_name,
             'age', public.age_years(p.birth_date),
             'area', p.area,
             'city', p.city,
             'verification_status', p.verification_status,
             'waitlist_status', p.waitlist_status,
             'selfie_path', v.selfie_path,
             'video_selfie_path', v.video_selfie_path,
             'voice', (select jsonb_build_object('path', vi.storage_path, 'question', vi.question, 'status', vi.status)
                         from public.voice_intros vi where vi.user_id = p.id order by vi.created_at desc limit 1),
             'video', (select jsonb_build_object('path', vd.storage_path, 'status', vd.status)
                         from public.video_intros vd where vd.user_id = p.id order by vd.created_at desc limit 1),
             'photos', coalesce((select jsonb_agg(m.storage_path order by m.position)
                                   from public.profile_media m where m.user_id = p.id and m.kind = 'photo'), '[]'::jsonb),
             'returning', (select ri.kind from auth.users u
                             join public.restricted_identities ri on ri.email_hash = public.email_hash(u.email)
                            where u.id = p.id),
             'submitted_at', v.submitted_at)
           order by v.submitted_at)
      from public.profiles p
      join public.verification_submissions v on v.user_id = p.id
     where p.onboarding_step = 'done'
       and (v.status = 'pending'
            or exists (select 1 from public.voice_intros vi where vi.user_id = p.id and vi.status = 'pending')
            or exists (select 1 from public.video_intros vd where vd.user_id = p.id and vd.status = 'pending'))
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke execute on function public.email_hash(text) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.begin_account_deletion() from public, anon;
revoke execute on function public.deletion_window_open() from public, anon;
grant execute on function public.begin_account_deletion() to authenticated;
-- Called by the storage delete policy, which runs as the signed-in user.
grant execute on function public.deletion_window_open() to authenticated;
