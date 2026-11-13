#!/usr/bin/env bash
# Thai prose on Sonnet + seed two at a time. Deploy function, then migration.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
SB="npx --yes supabase@2.120.0"
echo "== 1/2 generate-route"
$SB functions deploy generate-route --project-ref hykhcatdsydtdhtgwrrb --use-api
echo "== 2/2 migration 20261017180000_seed_two_at_a_time"
TMP=$(mktemp -t apply.XXXXXX.sql)
{ echo 'begin;'; cat supabase/migrations/20261017180000_seed_two_at_a_time.sql
  echo "insert into supabase_migrations.schema_migrations (version, name) values ('20261017180000', 'seed_two_at_a_time') on conflict do nothing;"
  echo 'commit;'; } > "$TMP"
$SB db query --linked -f "$TMP"
rm -f "$TMP"
echo "== done"
