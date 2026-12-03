# routte_flutter

Routte member app in Flutter (iOS first). Bundle id `to.routte.app`.

## Run

```sh
tool/sync_i18n.sh                 # copy src/i18n/locales/{en,th}.json into assets
# env.json is git-ignored: {"SUPABASE_PUBLISHABLE_KEY": "<publishable key>"}
flutter run --dart-define-from-file=env.json
```

The Supabase URL defaults to the production project; override with `SUPABASE_URL`.

## What is here

- `packages/routte_core` (shared with the merchant app) — the v1.0 dark theme tokens (HSL values from `src/index.css`), `rtText()` (Thai always uses Anuphan with **no letter-spacing**), the bundled fonts (all SIL OFL, static instances so every weight renders), the TH/EN i18n runtime and the Supabase bootstrap.
- `assets/i18n/` — TH/EN from the React app's own JSON (`tool/sync_i18n.sh`), plus Flutter-only strings in `overlay_*.json` that win on conflict (`lib/core/strings.dart`); `{{var}}` interpolation like i18next.

## Pilot scope

The Phuket pilot is the Route Pass only: Home (pass first), My passes, wallet and redeem, recap, account. AI routes, Walk Mode, Explore, Passport and Pro are hidden behind `Features.aiProduct` (`lib/core/features.dart`); their code stays. `--dart-define=AI_PRODUCT=true` shows the Home entry points again.

A partner `?ref=` is first touch for 30 days (`lib/core/ref.dart`), the same rule as the web.
