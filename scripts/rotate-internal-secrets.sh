#!/usr/bin/env bash
# Rotates the internal secrets the cron jobs and edge functions share:
#   PUSH_SECRET   — function secret  + vault 'push_secret'   (send-push, push-nudges,
#                   reconcile-pos-charges, maintenance, hot-route re-warm)
#   PAYOUT_SECRET — function secret  + vault 'payout_secret' (payout-merchants)
# New values are generated here and never printed. The old PUSH_SECRET was
# committed in early migrations, so it must not stay in use.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
SB="npx --yes supabase@2.120.0"
REF=hykhcatdsydtdhtgwrrb
umask 077

PUSH=$(openssl rand -hex 32)
PAYOUT=$(openssl rand -hex 32)

echo "== 1/2 function secrets"
$SB secrets set --project-ref "$REF" "PUSH_SECRET=$PUSH" "PAYOUT_SECRET=$PAYOUT" >/dev/null
echo "   PUSH_SECRET and PAYOUT_SECRET set"

echo "== 2/2 vault (what the cron jobs send)"
TMP=$(mktemp -t vault.XXXXXX.sql)
trap 'rm -f "$TMP"' EXIT
cat > "$TMP" <<SQL
begin;
select vault.update_secret(id, '$PUSH') from vault.secrets where trim(name) = 'push_secret';
select vault.update_secret(id, '$PAYOUT') from vault.secrets where trim(name) = 'payout_secret';
select vault.create_secret('$PAYOUT', 'payout_secret')
  where not exists (select 1 from vault.secrets where trim(name) = 'payout_secret');
commit;
SQL
$SB db query --linked -f "$TMP" >/dev/null
echo "   vault push_secret updated, payout_secret set"

unset PUSH PAYOUT
echo "== done. Values were not printed and are not stored anywhere else."
