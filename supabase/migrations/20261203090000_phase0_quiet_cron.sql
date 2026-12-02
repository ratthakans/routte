-- Phase 0 (fix-plan-v9 0.2): the project is pre-launch on the Free plan and the
-- Chiang Mai launch is cancelled. Stop jobs that spend AI/Google money or run
-- every 5-15 minutes with no traffic. Kept: maintenance-daily,
-- cleanup-web-vitals-daily, payout-merchants-nightly.
do $$
declare j text;
begin
  foreach j in array array[
    'refresh-poi-quality-15m', 'refresh-city-poi-trends-15m',
    'refresh-hot-routes', 'seed-hot-routes', 'refresh-chiang-mai-places',
    'curate-chiang-mai', 'curate-chiang-mai-topup', 'curate-chiang-mai-samples',
    'push-weekend-nudge', 'push-stale-route', 'weekly-market-snapshot',
    'expire-stale-pos-charges', 'reconcile-pos-charges', 'void-stale-redemptions'
  ] loop
    if exists (select 1 from cron.job where jobname = j) then
      perform cron.unschedule(j);
    end if;
  end loop;
end $$;
