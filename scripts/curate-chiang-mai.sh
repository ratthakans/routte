#!/usr/bin/env bash
# Chiang Mai's First 300 + speed (2026-10-17). Order matters:
#   1. edge functions — generate-route reads interim writeups, curate-city
#      must exist before its cron fires
#   2. migration 20261017090000 — 'interim' writeups, curate_runs, the
#      temporary cron curate-chiang-mai (starts within a minute) and the
#      nightly seed-hot-routes
# No secrets here: the crons read push_secret from the vault, the functions
# read PUSH_SECRET / GOOGLE_MAPS_API_KEY / ANTHROPIC_API_KEY from their env.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
SB="npx --yes supabase@2.120.0"
REF=hykhcatdsydtdhtgwrrb

echo "== 1/2 edge functions"
for f in curate-city generate-route discover-pois; do
  echo "-- $f"
  $SB functions deploy "$f" --project-ref "$REF" --use-api
done

echo "== 2/2 migration 20261017090000_cm_catalogue_and_speed"
TMP=$(mktemp -t apply.XXXXXX.sql)
{
  echo 'begin;'
  cat supabase/migrations/20261017090000_cm_catalogue_and_speed.sql
  echo "insert into supabase_migrations.schema_migrations (version, name) values ('20261017090000', 'cm_catalogue_and_speed') on conflict do nothing;"
  echo 'commit;'
} > "$TMP"
$SB db query --linked -f "$TMP"
rm -f "$TMP"
echo "   migration applied — cron curate-chiang-mai runs every minute until done (~1 h)"

cat <<'MSG'

== watch progress (read-only; re-run as often as you like)
npx --yes supabase@2.120.0 db query --linked "
  select coalesce(source_data->'curate'->>'status', 'not yet') as status, count(*)
    from public.pois where source = 'osm' and city ilike 'Chiang Mai%' group by 1 order by 2 desc;"
npx --yes supabase@2.120.0 db query --linked "
  select city, done_at, lease_until, stats from public.curate_runs;"

Done when curate_runs.done_at is set (the cron then unschedules itself:
select jobname from cron.job where jobname = 'curate-chiang-mai' → no row).
Stop early: select cron.unschedule('curate-chiang-mai');
MSG
