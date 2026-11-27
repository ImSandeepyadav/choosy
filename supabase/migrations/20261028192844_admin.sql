-- Module 7: review queue, reports, waitlist admission and welcome coins.
-- Admins are profiles with is_admin = true (set in the SQL editor only). Every admin RPC checks it.

-- Admin check for RPCs. The SQL editor (no auth.uid()) counts as an admin.
create function public.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null and coalesce(auth.role(), '') in ('', 'service_role') then return; end if;
  if not coalesce((select is_admin from public.profiles where id = auth.uid()), false) then
    raise exception 'ADMINS_ONLY';
  end if;
end;
$$;

-- Applies a verification / intro review to one user. Approving verification grants the
-- 30 welcome coins once (frame 15 history: "Welcome coins · Verification complete").
create function public.apply_review(p_user uuid, p_approve boolean, p_admit boolean, p_reason text)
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
  end if;
  return v_profile;
end;
$$;

-- Replaces the Module 2b helper (same signature): SQL editor by email.
create or replace function public.admin_review_user(p_email text, p_approve boolean default true, p_admit boolean default true, p_reason text default null)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
begin
  perform public.require_admin();
  select id into v_uid from auth.users where lower(email) = lower(p_email);
  if v_uid is null then raise exception 'USER_NOT_FOUND'; end if;
  return public.apply_review(v_uid, p_approve, p_admit, p_reason);
end;
$$;

-- In-app review (admin screen).
create function public.admin_review(p_user uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  -- Boys are admitted separately (waitlist), unless the city has room right away.
  perform public.apply_review(p_user, p_approve, false, p_reason);
  if p_approve then
    perform public.admit_waitlisted((select city from public.profiles where id = p_user));
  end if;
end;
$$;

-- Waitlist rule: at most 3 admitted boys per verified girl in a city, first come first in.
create function public.admit_waitlisted(p_city text)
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

-- Pending reviews with media paths (storage RLS lets admins read every Choosy bucket).
create function public.admin_queue()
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

create function public.admin_reports()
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
             'id', r.id,
             'reason', r.reason,
             'details', r.details,
             'also_block', r.also_block,
             'created_at', r.created_at,
             'reporter', jsonb_build_object('id', a.id, 'first_name', a.first_name, 'role', a.role),
             'reported', jsonb_build_object('id', b.id, 'first_name', b.first_name, 'role', b.role,
                                            'open_reports', (select count(*) from public.reports x where x.reported_id = b.id and x.status = 'open')),
             'recent_messages', coalesce((
               select jsonb_agg(jsonb_build_object('mine', m.sender_id = a.id, 'body', m.body, 'kind', m.kind, 'blocked', m.blocked, 'at', m.created_at)
                                order by m.created_at)
                 from (select * from public.messages m2 where m2.friendship_id = r.friendship_id
                        order by m2.created_at desc limit 20) m), '[]'::jsonb))
           order by r.created_at)
      from public.reports r
      join public.profiles a on a.id = r.reporter_id
      join public.profiles b on b.id = r.reported_id
     where r.status = 'open'
  ), '[]'::jsonb);
end;
$$;

-- 'ban' bans the reported user; 'dismiss' un-hides them and reopens the chat unless it was blocked.
create function public.admin_resolve_report(p_report uuid, p_action text, p_note text default null)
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
     where id = r.friendship_id and status = 'frozen';
  else
    raise exception 'UNKNOWN_ACTION';
  end if;
end;
$$;

-- Waitlist overview per city, and manual admission.
create function public.admin_waitlist()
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
             'city', c.city,
             'verified_girls', c.girls,
             'admitted_boys', c.admitted,
             'waiting_boys', c.waiting,
             'room', greatest(0, 3 * c.girls - c.admitted))
           order by c.city)
      from (select city,
                   count(*) filter (where role = 'girl' and verification_status = 'approved' and not is_banned) girls,
                   count(*) filter (where role = 'boy' and waitlist_status = 'admitted') admitted,
                   count(*) filter (where role = 'boy' and waitlist_status = 'waiting' and onboarding_step = 'done') waiting
              from public.profiles where city is not null group by city) c
  ), '[]'::jsonb);
end;
$$;

create function public.admin_admit_city(p_city text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return public.admit_waitlisted(p_city);
end;
$$;

revoke execute on function public.require_admin() from public, anon, authenticated;
revoke execute on function public.apply_review(uuid, boolean, boolean, text) from public, anon, authenticated;
revoke execute on function public.admit_waitlisted(text) from public, anon, authenticated;
revoke execute on function public.admin_review_user(text, boolean, boolean, text) from public, anon, authenticated;
grant execute on function public.admin_review_user(text, boolean, boolean, text) to service_role;
revoke execute on function public.admin_review(uuid, boolean, text) from public, anon;
revoke execute on function public.admin_queue() from public, anon;
revoke execute on function public.admin_reports() from public, anon;
revoke execute on function public.admin_resolve_report(uuid, text, text) from public, anon;
revoke execute on function public.admin_waitlist() from public, anon;
revoke execute on function public.admin_admit_city(text) from public, anon;
grant execute on function public.admin_review(uuid, boolean, text) to authenticated;
grant execute on function public.admin_queue() to authenticated;
grant execute on function public.admin_reports() to authenticated;
grant execute on function public.admin_resolve_report(uuid, text, text) to authenticated;
grant execute on function public.admin_waitlist() to authenticated;
grant execute on function public.admin_admit_city(text) to authenticated;
