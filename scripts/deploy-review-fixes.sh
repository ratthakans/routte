#!/usr/bin/env bash
# One-off deploy for PR #2 (review fixes). Order matters:
#   1. migration (stripe-webhook / payout-merchants read needs_review)
#   2. edge functions
# Merging the PR (Vercel) comes after this succeeds.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
SB="npx --yes supabase@2.120.0"
REF=hykhcatdsydtdhtgwrrb

echo "== 1/2 migration 20261014090000_review_fixes"
TMP=$(mktemp -t apply.XXXXXX.sql)
{
  echo 'begin;'
  cat supabase/migrations/20261014090000_review_fixes.sql
  echo "insert into supabase_migrations.schema_migrations (version, name) values ('20261014090000', 'review_fixes') on conflict do nothing;"
  echo 'commit;'
} > "$TMP"
$SB db query --linked -f "$TMP"
rm -f "$TMP"
echo "   migration applied"

echo "== 2/2 edge functions"
FUNCS=(
  stripe-webhook payout-merchants confirm-charge reconcile-pos-charges request-charge refund-pos-charge
  revenuecat-webhook send-email launch-email create-connect-account
  generate-route swap-stop discover-pois recompute-route geocode-address reverse-geocode
  structure-story maintenance send-push push-nudges refresh-taste-profile poi-import
)
for f in "${FUNCS[@]}"; do
  echo "-- $f"
  $SB functions deploy "$f" --project-ref "$REF" --use-api
done
echo "== done: ${#FUNCS[@]} functions deployed"
