-- Guests are spread, not sold (decided 2026-09-25).
--
-- A venue says how many Routte guests it can take in a day, or pauses for
-- today. Once a venue has had that many, Routte sends people elsewhere. It is
-- the venue's own setting and it is free — there is no paid way around it,
-- because paying to keep receiving guests another venue would have had is
-- paid ranking by another name ("money buys tools, never people").
--
-- "Guests sent" = distinct members who started a Routte that includes the
-- venue (poi_interactions action 'routed', logged when a trip starts), counted
-- per Bangkok calendar day. The route engine also uses the 7-day count to
-- rotate: among places that fit equally, the ones Routte has sent fewer people
-- to lately come first. The rule is public: routte.to/how-routte-chooses.
begin;

alter table public.pois
  add column if not exists routte_daily_cap int
    check (routte_daily_cap is null or routte_daily_cap between 0 and 500),
  add column if not exists routte_paused_on date;

create index if not exists idx_poi_interactions_routed
  on public.poi_interactions (poi_id, created_at) where action = 'routed';

-- Engine read: exposure for a set of catalogue places. Service role only.
create or replace function public.routte_exposure(p_ids uuid[])
returns table (poi_id uuid, today int, week int, cap int, paused boolean, is_full boolean)
language sql
stable
security definer
set search_path = public
as $$
  with bkk as (
    select (date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok') as day_start,
           (now() at time zone 'Asia/Bangkok')::date as today
  ), counts as (
    select substr(i.poi_id, 4)::uuid as poi_id,
           count(distinct i.user_id) filter (where i.created_at >= (select day_start from bkk)) as today,
           count(distinct (i.user_id, (i.created_at at time zone 'Asia/Bangkok')::date)) as week
      from public.poi_interactions i
     where i.action = 'routed'
       and i.poi_id = any (select 'db:' || x::text from unnest(p_ids) x)
       and i.created_at >= now() - interval '7 days'
     group by 1
  )
  select p.id,
         coalesce(c.today, 0)::int,
         coalesce(c.week, 0)::int,
         p.routte_daily_cap,
         coalesce(p.routte_paused_on = (select today from bkk), false),
         coalesce(p.routte_paused_on = (select today from bkk), false)
           or (p.routte_daily_cap is not null and coalesce(c.today, 0) >= p.routte_daily_cap)
    from public.pois p
    left join counts c on c.poi_id = p.id
   where p.id = any (p_ids);
$$;
revoke all on function public.routte_exposure(uuid[]) from public, anon, authenticated;

-- Venue (owner) or admin: set the daily cap (null = no cap) and pause/unpause today.
create or replace function public.set_routte_capacity(p_poi_id uuid, p_cap int, p_pause_today boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not (exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid())
          or public.has_role(auth.uid(), 'admin')) then
    raise exception 'not_owner';
  end if;
  if p_cap is not null and (p_cap < 0 or p_cap > 500) then raise exception 'bad_cap'; end if;
  update public.pois
     set routte_daily_cap = p_cap,
         routte_paused_on = case when p_pause_today then (now() at time zone 'Asia/Bangkok')::date else null end
   where id = p_poi_id;
end;
$$;

-- Venue (owner) or admin: where today stands.
create or replace function public.my_routte_capacity(p_poi_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare r record;
begin
  if not (exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid())
          or public.has_role(auth.uid(), 'admin')) then
    raise exception 'not_owner';
  end if;
  select * into r from public.routte_exposure(array[p_poi_id]);
  return jsonb_build_object('cap', r.cap, 'paused', coalesce(r.paused, false), 'today', coalesce(r.today, 0),
                            'week', coalesce(r.week, 0), 'full', coalesce(r.is_full, false));
end;
$$;

revoke all on function public.set_routte_capacity(uuid, int, boolean) from public, anon;
revoke all on function public.my_routte_capacity(uuid) from public, anon;
grant execute on function public.set_routte_capacity(uuid, int, boolean) to authenticated;
grant execute on function public.my_routte_capacity(uuid) to authenticated;

commit;
