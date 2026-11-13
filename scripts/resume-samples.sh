#!/usr/bin/env bash
# Run AFTER topping up Anthropic credits: resets the sample run's counters and
# restarts its cron (same definition as migration 20261017220000_cut_ai_cost).
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
TMP=$(mktemp -t resume.XXXXXX.sql)
{ echo 'begin;'
  echo "update public.curate_runs set done_at = null, lease_until = null, stats = '{}'::jsonb, updated_at = now() where city = 'Chiang Mai:samples';"
  sed -n "/^select cron.schedule('curate-chiang-mai-samples'/,/^\$cron\$);/p" supabase/migrations/20261017220000_cut_ai_cost.sql
  echo 'commit;'; } > "$TMP"
npx --yes supabase@2.120.0 db query --linked -f "$TMP"; rm -f "$TMP"
echo "== samples resumed (~10 min for the remaining places)"
