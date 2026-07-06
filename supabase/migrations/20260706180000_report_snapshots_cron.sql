-- Phase 4 — scheduled report snapshots. Weekly capture of the anonymized
-- aggregate into data_report_snapshots so buyers get quarter-over-quarter
-- history (the Trends subscription), and the API can serve a time series.

create extension if not exists pg_cron;

-- Capture one snapshot (service-role / cron only).
create or replace function public.snapshot_market_report(p_days int default 30)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  insert into public.data_report_snapshots (window_days, payload)
  values (greatest(coalesce(p_days, 30), 1), public._market_intelligence_compute(p_days, 1))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.snapshot_market_report(int) from public;
grant execute on function public.snapshot_market_report(int) to service_role;

-- Admin: list recent snapshots (totals only — light payload for the dashboard).
create or replace function public.list_report_snapshots(p_limit int default 12)
returns table (id uuid, window_days int, created_at timestamptz, totals jsonb)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then raise exception 'forbidden'; end if;
  return query
    select s.id, s.window_days, s.created_at, s.payload -> 'totals'
    from public.data_report_snapshots s
    order by s.created_at desc
    limit greatest(coalesce(p_limit, 12), 1);
end;
$$;
revoke all on function public.list_report_snapshots(int) from public;
grant execute on function public.list_report_snapshots(int) to authenticated;

-- Weekly schedule (Mondays 00:00 UTC). Re-runnable: drop an existing job first.
do $$
begin
  perform cron.unschedule('weekly-market-snapshot')
  where exists (select 1 from cron.job where jobname = 'weekly-market-snapshot');
exception when others then null;
end;
$$;
select cron.schedule('weekly-market-snapshot', '0 0 * * 1', $$select public.snapshot_market_report(30)$$);

-- Seed one snapshot now so history is non-empty for the demo.
select public.snapshot_market_report(30);
