-- Preview catalogue: the 300 fictional sample venues (source = 'demo', city
-- "Demo Chiang Mai") become readable by everyone while the First 300 real
-- places are curated, so members can see what Routte will be like.
--
-- The app labels every sample venue as such ("ร้านตัวอย่าง") and locks the
-- actions that would send someone to a real street — directions, starting a
-- trip — so a fictional place is never presented as one you can visit.
--
-- One switch closes it again: set preview_catalogue to false below (or
-- `update public.app_flags set enabled = false where key = 'preview_catalogue'`)
-- and the sample venues go back to admin and demo accounts only. The route
-- engine has the matching PREVIEW_CATALOGUE secret.
begin;

create table if not exists public.app_flags (
  key text primary key,
  enabled boolean not null default false,
  note text,
  updated_at timestamptz not null default now()
);
alter table public.app_flags enable row level security;
drop policy if exists "Flags readable by all" on public.app_flags;
create policy "Flags readable by all" on public.app_flags for select using (true);
-- Read-only from the API. No write policy on purpose: a FOR ALL policy that
-- calls has_role() is also evaluated on anon SELECTs, and anon may not execute
-- has_role (the same failure the demo_policy_anon migration fixed). Flags are
-- flipped with SQL.
grant select on public.app_flags to anon, authenticated;

insert into public.app_flags (key, enabled, note)
values ('preview_catalogue', true, 'Sample venues visible to all members, labelled, until the First 300 are curated')
on conflict (key) do update set enabled = excluded.enabled, note = excluded.note, updated_at = now();

create or replace function public.can_see_demo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select enabled from public.app_flags where key = 'preview_catalogue'), false)
      or (auth.uid() is not null and exists (
            select 1 from public.user_roles
             where user_id = auth.uid() and role in ('admin'::public.app_role, 'demo'::public.app_role)
          ));
$$;
revoke all on function public.can_see_demo() from public;
grant execute on function public.can_see_demo() to anon, authenticated;

commit;
