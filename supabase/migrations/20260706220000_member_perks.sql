-- Sprint B — perk discovery. The redemption loop's #1 leak: members had no way
-- to find which venues honor their badges. This lists every published deal the
-- caller is eligible for, with the venue + best value, reusing the exact
-- eligibility logic from verify_redemption (effective_badges + overrides).

create or replace function public.member_perks(p_city text default null)
returns table (
  poi_id     uuid,
  poi_name   text,
  city       text,
  lat        double precision,
  lng        double precision,
  place_id   text,
  category   text,
  deal_id    uuid,
  title      text,
  value_desc text
)
language plpgsql
security definer
set search_path = public
as $$
declare v_badges uuid[];
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  v_badges := public.effective_badges(auth.uid());

  return query
  select p.id, p.name, p.city, p.lat, p.lng, p.place_id, p.category,
         d.id, d.title,
         public.deal_value_desc(coalesce(ov.value, d.base_value))
  from public.deals d
  join public.pois p on p.id = d.poi_id and p.is_active
  left join lateral (
    select o.value
    from public.deal_badge_overrides o
    where o.deal_id = d.id and o.badge_id = any(v_badges)
    order by public.deal_value_rank(o.value) desc
    limit 1
  ) ov on true
  where d.status = 'published'
    and (cardinality(d.required_badges) = 0 or d.required_badges && v_badges)
    and (p_city is null or p.city ilike p_city || '%')
  order by p.city, public.deal_value_rank(coalesce(ov.value, d.base_value)) desc
  limit 100;
end;
$$;

revoke all on function public.member_perks(text) from public;
grant execute on function public.member_perks(text) to authenticated;
