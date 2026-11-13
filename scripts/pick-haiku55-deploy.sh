#!/usr/bin/env bash
# Place picking on Haiku 5.5 (falls back to Haiku 4.5). Function only, no migration.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/bin:$PATH"
npx --yes supabase@2.120.0 functions deploy generate-route --project-ref hykhcatdsydtdhtgwrrb --use-api
echo "== done"
