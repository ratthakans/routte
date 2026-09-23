-- Ending a live signal ends it now.
--
-- The table required expires_at > created_at, so "end" had to set
-- expires_at = greatest(created_at + 1 second, now()). A venue that tapped a
-- signal and then End (or busy, then quiet) within the same second left the
-- old one showing to travellers for up to a second more — and inside one
-- transaction, where now() never moves, it never looked ended at all.
-- expires_at may now equal created_at, and ending sets it to now().

alter table public.poi_live_updates drop constraint if exists poi_live_updates_check;
alter table public.poi_live_updates add constraint poi_live_updates_check
  check (expires_at >= created_at and expires_at <= created_at + interval '24 hours');

create or replace function public.post_live_update(
  p_poi_id uuid,
  p_kind text,
  p_hours numeric default null,
  p_note text default null
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_hours numeric;
begin
  if not exists (select 1 from public.pois where id = p_poi_id and claimed_by = auth.uid())
     and not public.has_role(auth.uid(), 'admin') then
    raise exception 'not_your_venue';
  end if;
  if p_kind not in ('sold_out', 'closing_early', 'live_music', 'special', 'busy', 'quiet') then
    raise exception 'bad_kind';
  end if;
  v_hours := least(24, greatest(0.5, coalesce(p_hours,
    case when p_kind in ('busy', 'quiet') then 2 else 8 end)));

  update public.poi_live_updates
     set expires_at = greatest(created_at, now())
   where poi_id = p_poi_id
     and expires_at > now()
     and (kind = p_kind
          or (p_kind = 'busy' and kind = 'quiet')
          or (p_kind = 'quiet' and kind = 'busy'));

  insert into public.poi_live_updates (poi_id, kind, note, created_by, expires_at)
  values (p_poi_id, p_kind, nullif(btrim(p_note), ''), auth.uid(), now() + make_interval(mins => (v_hours * 60)::int))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.clear_live_update(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.poi_live_updates u
     set expires_at = greatest(u.created_at, now())
   where u.id = p_id
     and u.expires_at > now()
     and (exists (select 1 from public.pois p where p.id = u.poi_id and p.claimed_by = auth.uid())
          or public.has_role(auth.uid(), 'admin'));
end;
$$;
