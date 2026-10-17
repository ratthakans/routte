-- Chiang Mai top-up to 300 + monthly Google refresh (2026-10-17). Re-runnable:
-- add column if not exists / create or replace / cron.schedule (replaces a job
-- of the same name). Apply as one file inside a transaction (README →
-- "Applying a migration"); never `db push`. Deploy curate-city FIRST (it
-- knows mode 'discover' / 'refresh' and calls curate_finish_job) —
-- scripts/cm-topup-refresh-deploy.sh does it in that order.
--
--  1. curate_runs.state (jsonb): non-counter progress of a run (e.g. the
--     discover queries already done). curate_lease() now returns it too.
--     Run keys: 'Chiang Mai' (the OSM pass, done), 'Chiang Mai:discover',
--     'Chiang Mai:refresh' — separate leases, counters and done flags.
--  2. curate_finish_job(run, delta, done, job, state): curate_finish() with an
--     explicit cron job name to unschedule when done (NULL = none) and a state
--     merge. curate_finish() stays for the OSM pass.
--  3. Cron curate-chiang-mai-topup (every minute, temporary): curate-city
--     mode 'discover' to 300 active real places; ≤ 120 Google calls over the
--     whole top-up (function default). Unschedules itself when done.
--  4. Cron refresh-chiang-mai-places (daily 21:00 UTC = 04:00 Bangkok,
--     permanent): curate-city mode 'refresh', ≤ 40 places a day whose Google
--     data is older than 30 days (missing fetched_at counts as old).

-- ── 1. curate_runs.state + curate_lease ─────────────────────────────────────
alter table public.curate_runs add column if not exists state jsonb not null default '{}'::jsonb;
comment on column public.curate_runs.state is
  'Non-counter progress of a curate-city run (discover: queries_done, reason, target; refresh: last_run_at, last_stale). Merged by curate_finish_job().';

create or replace function public.curate_lease(p_city text, p_seconds int)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v jsonb;
begin
  insert into public.curate_runs (city, lease_until)
  values (p_city, now() + make_interval(secs => greatest(10, least(p_seconds, 600))))
  on conflict (city) do update
     set lease_until = excluded.lease_until, updated_at = now()
   where public.curate_runs.lease_until is null or public.curate_runs.lease_until < now()
  returning jsonb_build_object('done', done_at is not null, 'stats', stats, 'state', state) into v;
  return v;
end;
$$;

-- ── 2. curate_finish_job ────────────────────────────────────────────────────
create or replace function public.curate_finish_job(p_run text, p_delta jsonb, p_done boolean, p_job text default null, p_state jsonb default null)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  update public.curate_runs r
     set stats = (
           select coalesce(jsonb_object_agg(k, coalesce((r.stats ->> k)::numeric, 0) + coalesce((p_delta ->> k)::numeric, 0)), '{}'::jsonb)
             from jsonb_object_keys(r.stats || coalesce(p_delta, '{}'::jsonb)) as k
         ),
         state = r.state || coalesce(p_state, '{}'::jsonb),
         lease_until = null,
         done_at = case when p_done then coalesce(r.done_at, now()) else r.done_at end,
         updated_at = now()
   where r.city = p_run;
  if p_done and p_job is not null then
    begin
      perform cron.unschedule(j.jobid) from cron.job j where j.jobname = p_job;
    exception when others then
      raise warning 'curate_finish_job: could not unschedule % (%)', p_job, sqlerrm;
    end;
  end if;
end;
$$;

revoke execute on function public.curate_lease(text, int) from public, anon, authenticated;
revoke execute on function public.curate_finish_job(text, jsonb, boolean, text, jsonb) from public, anon, authenticated;
grant execute on function public.curate_lease(text, int) to service_role;
grant execute on function public.curate_finish_job(text, jsonb, boolean, text, jsonb) to service_role;

-- ── 3. cron: curate-chiang-mai-topup (temporary) ────────────────────────────
-- Every minute; a run holds the lease ~150s, so overlapping calls answer
-- {busy:true} and cost nothing. Removes itself (curate_finish_job) when done;
-- the WHERE keeps it silent should the unschedule ever fail.
select cron.schedule('curate-chiang-mai-topup', '* * * * *', $cron$
  select net.http_post(
    url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/curate-city',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-maint-secret',(select decrypted_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1)
    ),
    body := '{"city":"Chiang Mai","mode":"discover","target":300,"batch":10}'::jsonb,
    timeout_milliseconds := 150000
  )
  where not exists (select 1 from public.curate_runs where city = 'Chiang Mai:discover' and done_at is not null)
$cron$);

-- ── 4. cron: refresh-chiang-mai-places (permanent) ──────────────────────────
-- Only places older than 30 days are picked, so after the first week of
-- backfill (≈ 270 places at 40/day) it is ≈ 9 Place Details calls a day.
select cron.schedule('refresh-chiang-mai-places', '0 21 * * *', $cron$
  select net.http_post(
    url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/curate-city',
    headers := jsonb_build_object(
      'Content-Type','application/json',
      'x-maint-secret',(select decrypted_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1)
    ),
    body := '{"city":"Chiang Mai","mode":"refresh","batch":40}'::jsonb,
    timeout_milliseconds := 150000
  )
$cron$);
