-- Phase 0 safety fixes (fix-plan-v9 0.5, 0.7, 0.9).

-- 0.7 Stripe webhook: remember whether an event finished, not just that it
-- arrived, so a crash or timeout mid-way is retried instead of skipped.
alter table public.billing_events
  add column if not exists status text not null default 'done' check (status in ('processing', 'done')),
  add column if not exists done_at timestamptz;

-- 0.5 A venue with money or content attached can't be hard-deleted; admins
-- archive it (is_active = false) instead. pos_charges and merchant_payouts
-- were already RESTRICT.
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname, a.attname as col
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'public.pois'::regclass and c.confdeltype = 'c'
       and c.conrelid::regclass::text in ('deals', 'redemptions', 'merchant_stripe_accounts', 'poi_writeups', 'poi_story_submissions')
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
    execute format('alter table %s add constraint %I foreign key (%I) references public.pois(id) on delete restrict', r.tbl, r.conname, r.col);
  end loop;
end $$;

-- 0.9 app_min_versions: production has RLS and these policies (made by hand);
-- make a fresh database match. Writes go through admin_set_min_build().
alter table public.app_min_versions enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_min_versions' and policyname = 'app_min_versions_read') then
    create policy app_min_versions_read on public.app_min_versions for select using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'app_min_versions' and policyname = 'app_min_versions_admin_write') then
    create policy app_min_versions_admin_write on public.app_min_versions for all
      using (public.has_role(auth.uid(), 'admin'::public.app_role))
      with check (public.has_role(auth.uid(), 'admin'::public.app_role));
  end if;
end $$;
