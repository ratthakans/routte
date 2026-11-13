#!/usr/bin/env bash
# Sample local stories for the Chiang Mai 300 (2026-10-17). Order matters:
#   1. curate-city — knows mode 'samples' (Claude Sonnet 5.5, Thai + English,
#      validated, stored ONLY in pois.source_data.sample_story); must be live
#      before the cron fires
#   2. migration 20261017200000_sample_stories — curate_set_sample() and the
#      temporary cron curate-chiang-mai-samples (starts within a minute, ~15
#      places a call, ≤ 320 Claude calls in all, unschedules itself)
# Then ship the app (npm run build / build:admin) so the labelled sample block
# appears; until then the samples sit unseen in source_data.
# No secrets here: the cron reads push_secret from the vault, the function
# reads PUSH_SECRET / ANTHROPIC_API_KEY from its env.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
SB="npx --yes supabase@2.120.0"
REF=hykhcatdsydtdhtgwrrb

echo "== 0/2 generate-route (opening hours at arrival)"
$SB functions deploy generate-route --project-ref "$REF" --use-api

echo "== 1/2 curate-city"
$SB functions deploy curate-city --project-ref "$REF" --use-api

echo "== 2/2 migration 20261017200000_sample_stories"
TMP=$(mktemp -t apply.XXXXXX.sql)
{
  echo 'begin;'
  cat supabase/migrations/20261017200000_sample_stories.sql
  echo "insert into supabase_migrations.schema_migrations (version, name) values ('20261017200000', 'sample_stories') on conflict do nothing;"
  echo 'commit;'
} > "$TMP"
$SB db query --linked -f "$TMP"
rm -f "$TMP"
echo "   migration applied — curate-chiang-mai-samples runs every minute until every place has a sample (≈ 20 runs)"

cat <<'MSG'

== watch progress (read-only; re-run as often as you like)
npx --yes supabase@2.120.0 db query --linked "
  select city, done_at, lease_until, stats, state from public.curate_runs where city = 'Chiang Mai:samples';"
npx --yes supabase@2.120.0 db query --linked "
  select count(*) filter (where source_data ? 'sample_story') as with_sample,
         count(*) filter (where source_data ? 'sample_skip') as skipped,
         count(*) as active_real
    from public.pois where is_active and coalesce(source, '') <> 'demo' and city ilike 'Chiang Mai%';"
npx --yes supabase@2.120.0 db query --linked "
  select name, source_data->'sample_story'->'lang'->'th'->>'story' as th, source_data->'sample_story'->>'story' as en
    from public.pois where source_data ? 'sample_story' and city ilike 'Chiang Mai%'
   order by source_data->'sample_story'->>'written_at' desc limit 5;"
npx --yes supabase@2.120.0 db query --linked "select public.heard_stats();"   # must NOT move: samples are not heard
npx --yes supabase@2.120.0 db query --linked "select jobname, schedule from cron.job where jobname = 'curate-chiang-mai-samples';"

Done when curate_runs 'Chiang Mai:samples' has done_at (state.reason: complete ·
call_cap); its cron then unschedules itself.
Stop early: select cron.unschedule('curate-chiang-mai-samples');
MSG
