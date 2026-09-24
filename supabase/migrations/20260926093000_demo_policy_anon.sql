-- Fix: the demo read policy called has_role(), which anon may not execute, so
-- every logged-out read of pois failed with "permission denied for function
-- has_role" (e.g. shared route pages). The check now goes through a small
-- security-definer function anyone may call: it only ever answers for the
-- caller, and says false for anon without touching user_roles.
create or replace function public.can_see_demo()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.user_roles
     where user_id = auth.uid() and role in ('admin'::public.app_role, 'demo'::public.app_role)
  );
$$;
revoke all on function public.can_see_demo() from public;
grant execute on function public.can_see_demo() to anon, authenticated;

drop policy if exists "Active POIs visible to all" on public.pois;
create policy "Active POIs visible to all" on public.pois
  for select using (
    is_active = true and (source is distinct from 'demo' or public.can_see_demo())
  );
