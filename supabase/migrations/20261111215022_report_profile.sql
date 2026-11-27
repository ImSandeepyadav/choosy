-- Frame 12: the Report flag on a boy's profile, before any chat exists.
-- report_user needs a friendship; this takes the boy's id. Same reasons, same 10-a-day limit,
-- same effect: the report goes to the team and his profile is hidden until review.
-- Only a girl who has finished onboarding can report a boy this way (Discover is girls only).

create function public.report_profile(
  p_user uuid,
  p_reason public.report_reason,
  p_details text default null,
  p_block boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_me public.profiles;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select * into v_me from public.profiles where id = v_uid;
  if v_me.role is distinct from 'girl' or v_me.onboarding_step <> 'done' then raise exception 'GIRLS_ONLY'; end if;
  if p_user is null or not exists (select 1 from public.profiles where id = p_user and role = 'boy') then
    raise exception 'INVALID_USER';
  end if;
  if (select count(*) from public.reports where reporter_id = v_uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'SLOW_DOWN';
  end if;
  insert into public.reports (reporter_id, reported_id, friendship_id, reason, details, also_block)
  values (v_uid, p_user, null, p_reason, nullif(pg_catalog.btrim(coalesce(p_details, '')), ''), coalesce(p_block, false));
  update public.profiles set hidden_for_review = true where id = p_user;
  if coalesce(p_block, false) then
    perform public.block_user(p_user);
  end if;
end;
$$;

revoke execute on function public.report_profile(uuid, public.report_reason, text, boolean) from public, anon;
grant execute on function public.report_profile(uuid, public.report_reason, text, boolean) to authenticated;
