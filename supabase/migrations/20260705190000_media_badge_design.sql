-- Media uploads (profile photos, event covers) + designable shield badges.

-- 1) Columns
alter table public.events add column if not exists cover_url text;
alter table public.badges add column if not exists design jsonb;

-- 2) Storage buckets (public read; writes scoped by RLS below)
insert into storage.buckets (id, name, public) values ('avatars','avatars',true)
  on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('event-covers','event-covers',true)
  on conflict (id) do nothing;

-- 3) Storage policies — public read, owner-scoped writes (path prefix = auth.uid()).
drop policy if exists "avatars read" on storage.objects;
drop policy if exists "avatars write own" on storage.objects;
drop policy if exists "avatars update own" on storage.objects;
drop policy if exists "avatars delete own" on storage.objects;
drop policy if exists "covers read" on storage.objects;
drop policy if exists "covers write own" on storage.objects;
drop policy if exists "covers update own" on storage.objects;
drop policy if exists "covers delete own" on storage.objects;

create policy "avatars read" on storage.objects for select using (bucket_id = 'avatars');
create policy "avatars write own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars update own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "covers read" on storage.objects for select using (bucket_id = 'event-covers');
create policy "covers write own" on storage.objects for insert to authenticated
  with check (bucket_id = 'event-covers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "covers update own" on storage.objects for update to authenticated
  using (bucket_id = 'event-covers' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "covers delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'event-covers' and (storage.foldername(name))[1] = auth.uid()::text);

-- 4) Community admins design their community's crest.
create or replace function public.set_badge_design(
  p_badge_id uuid, p_name text, p_icon text, p_design jsonb
) returns void language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  select community_id into cid from public.badges where id = p_badge_id;
  if cid is null then raise exception 'Badge is not a community badge'; end if;
  if not (public.is_community_admin(cid) or public.has_role(auth.uid(), 'admin'::app_role)) then
    raise exception 'Not authorized';
  end if;
  update public.badges set
    name   = coalesce(nullif(p_name, ''), name),
    icon   = coalesce(nullif(p_icon, ''), icon),
    design = coalesce(p_design, design)
  where id = p_badge_id;
end $$;
grant execute on function public.set_badge_design(uuid, text, text, jsonb) to authenticated;

-- 5) Backfill a default shield design so every existing badge renders as a crest.
update public.badges set design = jsonb_build_object(
  'shape', 'heater',
  'color', case source
    when 'tier' then case tier when 'free' then '#10b981' when 'nomad' then '#f97316' else '#334155' end
    when 'corporate' then '#2f6bff' else '#f97316' end,
  'finish', case when source = 'tier' and tier = 'vip' then 'metal' else 'enamel' end,
  'rim', case source when 'tier' then case tier when 'vip' then 'silver' when 'free' then 'bronze' else 'gold' end else 'gold' end,
  'emblem', icon
) where design is null;
