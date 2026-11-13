#!/usr/bin/env bash
# Chiang Mai top-up to 300 + monthly Google refresh (2026-10-17). Order matters:
#   1. curate-city — knows mode 'discover' / 'refresh' and calls
#      curate_finish_job(); must be live before the crons fire
#   2. migration 20261017150000_cm_topup_refresh — curate_runs.state,
#      curate_lease() returning state, curate_finish_job(), the temporary cron
#      curate-chiang-mai-topup (starts within a minute, ≤ 120 Google calls in
#      all, unschedules itself) and the daily cron refresh-chiang-mai-places
# No secrets here: the crons read push_secret from the vault, the function
# reads PUSH_SECRET / GOOGLE_MAPS_API_KEY from its env.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
SB="npx --yes supabase@2.120.0"
REF=hykhcatdsydtdhtgwrrb

echo "== 1/2 curate-city"
$SB functions deploy curate-city --project-ref "$REF" --use-api

echo "== 2/2 migration 20261017150000_cm_topup_refresh"
TMP=$(mktemp -t apply.XXXXXX.sql)
{
  echo 'begin;'
  cat supabase/migrations/20261017150000_cm_topup_refresh.sql
  echo "insert into supabase_migrations.schema_migrations (version, name) values ('20261017150000', 'cm_topup_refresh') on conflict do nothing;"
  echo 'commit;'
} > "$TMP"
$SB db query --linked -f "$TMP"
rm -f "$TMP"
echo "   migration applied — curate-chiang-mai-topup runs every minute until 300 (or its queries / call cap run out)"

cat <<'MSG'

== watch progress (read-only; re-run as often as you like)
npx --yes supabase@2.120.0 db query --linked "select public.heard_stats();"
npx --yes supabase@2.120.0 db query --linked "
  select city, done_at, lease_until, stats, state - 'queries_done' as state,
         jsonb_array_length(coalesce(state->'queries_done', '[]')) as queries_done
    from public.curate_runs order by city;"
npx --yes supabase@2.120.0 db query --linked "
  select source_data->'curate'->>'bucket' as bucket, category, count(*)
    from public.pois where source = 'google_import' and city ilike 'Chiang Mai%' and is_active
   group by 1, 2 order by 1, 3 desc;"
npx --yes supabase@2.120.0 db query --linked "
  select count(*) filter (where source_data->'google'->>'fetched_at' is null) as never_fetched,
         count(*) filter (where (source_data->'google'->>'fetched_at')::timestamptz < now() - interval '30 days') as stale,
         count(*) as active_real
    from public.pois where is_active and coalesce(source, '') <> 'demo' and city ilike 'Chiang Mai%' and place_id is not null;"
npx --yes supabase@2.120.0 db query --linked "
  select jobname, schedule from cron.job where jobname in ('curate-chiang-mai-topup', 'refresh-chiang-mai-places');"

Top-up done when curate_runs 'Chiang Mai:discover' has done_at (state.reason:
target · exhausted · call_cap); its cron then unschedules itself.
Stop early: select cron.unschedule('curate-chiang-mai-topup');
The refresh runs daily at 21:00 UTC (04:00 Bangkok); its first week backfills
fetched_at for the ~270 places already active (40 a day).
MSG
