-- Demo catalogue: fictional venues for showing Routte full, never to members.
--
-- Rows are source = 'demo' in the city 'Demo Chiang Mai'. Every member-facing
-- read keys on 'Chiang Mai%' (Explore, the route engine, network_stats, the
-- admin First 300), which 'Demo Chiang Mai' does not match — and on top of
-- that, the read policy below hides demo rows from anyone who is not an admin
-- or a demo account. The engine (service role, so no RLS) checks the role
-- itself before it will build a route in a demo city.
--
-- Remove it all with: delete from public.pois where source = 'demo';

alter table public.pois drop constraint if exists pois_source_check;
alter table public.pois add constraint pois_source_check
  check (source is null or source in ('osm', 'curator', 'merchant', 'google_import', 'manual', 'demo'));

drop policy if exists "Active POIs visible to all" on public.pois;
create policy "Active POIs visible to all" on public.pois
  for select using (
    is_active = true
    and (
      source is distinct from 'demo'
      or public.has_role(auth.uid(), 'admin'::public.app_role)
      or public.has_role(auth.uid(), 'demo'::public.app_role)
    )
  );

create index if not exists idx_pois_demo on public.pois (source) where source = 'demo';
