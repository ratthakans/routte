#!/usr/bin/env bash
# Align the backend with the launch keynote (2026-10-17). Order matters:
#   1. curate-city   — stops writing interim prose (facts-only highlights), so
#                      nothing new lands after the migration clears it
#   2. migration 20261017120000_align_keynote — route_generations.kind +
#      reserve_route_generation(p_user, p_limit, p_kind), interim rows cleared
#      to facts, heard_stats(), launch night 19 Dec, Routte 100 Pro to 31 Jan
#   3. generate-route — sends `facts` instead of interim prose, Walk Mode free
#                      until WALK_FREE_UNTIL (calls the new p_kind argument,
#                      so it must come after the migration)
#   4. launch-email  — 19 December / 22 December copy (th + en)
# No secrets here. Optional function secrets (defaults in code):
#   WALK_FREE_UNTIL (2027-01-31T23:59:59+07:00), WALK_FREE_DAILY (20).
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
SB="npx --yes supabase@2.120.0"
REF=hykhcatdsydtdhtgwrrb

deploy() {
  echo "-- $1"
  $SB functions deploy "$1" --project-ref "$REF" --use-api
}

echo "== 1/4 curate-city"
deploy curate-city

echo "== 2/4 migration 20261017120000_align_keynote"
TMP=$(mktemp -t apply.XXXXXX.sql)
{
  echo 'begin;'
  cat supabase/migrations/20261017120000_align_keynote.sql
  echo "insert into supabase_migrations.schema_migrations (version, name) values ('20261017120000', 'align_keynote') on conflict do nothing;"
  echo 'commit;'
} > "$TMP"
$SB db query --linked -f "$TMP"
rm -f "$TMP"

echo "== 3/4 generate-route"
deploy generate-route

echo "== 4/4 launch-email"
deploy launch-email

cat <<'MSG'

== check (read-only)
npx --yes supabase@2.120.0 db query --linked "select public.heard_stats();"
npx --yes supabase@2.120.0 db query --linked "
  select count(*) filter (where description is not null or activity is not null) as prose_left, count(*)
    from public.poi_writeups where source = 'interim';"
npx --yes supabase@2.120.0 db query --linked "select event, starts_at, doors_at from public.launch_events;"

Then regenerate src/integrations/supabase/types.ts
(supabase gen types typescript --linked --schema public) for heard_stats and
route_generations.kind.
MSG
