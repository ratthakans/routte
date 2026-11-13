#!/usr/bin/env bash
# Cut AI cost: prose + samples on Haiku 5.5, seed 8 combos, resume samples.
# Run AFTER the Anthropic balance is topped up (the sample cron starts at once).
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
SB="npx --yes supabase@2.120.0"; REF=hykhcatdsydtdhtgwrrb
$SB functions deploy generate-route --project-ref "$REF" --use-api
$SB functions deploy curate-city --project-ref "$REF" --use-api
TMP=$(mktemp -t apply.XXXXXX.sql)
{ echo 'begin;'; cat supabase/migrations/20261017220000_cut_ai_cost.sql
  echo "insert into supabase_migrations.schema_migrations (version, name) values ('20261017220000', 'cut_ai_cost') on conflict do nothing;"
  echo 'commit;'; } > "$TMP"
$SB db query --linked -f "$TMP"; rm -f "$TMP"
echo "== done"
