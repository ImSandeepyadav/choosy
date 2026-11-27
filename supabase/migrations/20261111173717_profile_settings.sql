-- My profile settings (frame 34): a boy turns "A girl can pay to see my photos and video" on or off.
-- Turning it off doesn't take back unlocks girls already paid for.

create function public.set_allow_paid_unlock(p_allow boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select role from public.profiles where id = auth.uid()) is distinct from 'boy' then
    raise exception 'BOYS_ONLY';
  end if;
  update public.profiles set allow_paid_unlock = coalesce(p_allow, true) where id = auth.uid();
end;
$$;

revoke execute on function public.set_allow_paid_unlock(boolean) from public, anon;
grant execute on function public.set_allow_paid_unlock(boolean) to authenticated;
