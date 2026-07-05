-- Top POIs loved by the user's community peers (drives community-aware generation).
-- Peers = anyone holding a community badge the user also holds. Signal = confirmed
-- redemptions at POIs in the target city. Sparse until data grows, then it sharpens.
create or replace function public.community_favorite_pois(
  _user_id uuid, _city text, _limit int default 8
) returns table(name text, hits bigint)
language sql stable security definer set search_path = public as $$
  with my_comms as (
    select b.community_id
    from public.user_badges ub
    join public.badges b on b.id = ub.badge_id
    where ub.user_id = _user_id
      and b.source = 'community' and b.community_id is not null
      and (ub.expires_at is null or ub.expires_at > now())
  ),
  peers as (
    select distinct ub.user_id
    from public.user_badges ub
    join public.badges b on b.id = ub.badge_id
    where b.source = 'community'
      and b.community_id in (select community_id from my_comms)
  )
  select p.name, count(*)::bigint as hits
  from public.redemptions r
  join public.pois p on p.id = r.poi_id
  where r.user_id in (select user_id from peers)
    and r.status in ('confirmed', 'verified')
    and (_city is null or p.city ilike _city || '%')
  group by p.name
  order by hits desc
  limit greatest(1, _limit);
$$;

grant execute on function public.community_favorite_pois(uuid, text, int) to authenticated, service_role;
