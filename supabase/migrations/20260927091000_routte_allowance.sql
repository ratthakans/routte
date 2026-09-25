-- How many Routtes the signed-in member has left this month, so Home can say
-- so before they press the button (they used to find out only after waiting
-- on the writing screen, at the free-limit wall).
--
-- Counts exactly what generate-route meters: rows in route_generations since
-- the start of the current UTC month. The limit mirrors the engine's
-- FREE_MONTHLY_ROUTES secret (10); change both together. Tier comes from
-- member_tier(), the one answer to "is this member Pro".
begin;

create or replace function public.my_routte_allowance()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tier text;
  v_used int;
  v_limit int := 10;
begin
  if v_uid is null then
    return null;
  end if;
  v_tier := public.member_tier(v_uid);
  select count(*) into v_used
    from public.route_generations
   where user_id = v_uid
     and created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc';
  return jsonb_build_object(
    'tier', v_tier,
    'used', v_used,
    'limit', case when v_tier = 'pro' then null else v_limit end,
    'left', case when v_tier = 'pro' then null else greatest(v_limit - v_used, 0) end
  );
end;
$$;

revoke all on function public.my_routte_allowance() from public, anon;
grant execute on function public.my_routte_allowance() to authenticated;

commit;
