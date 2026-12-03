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

- `lib/theme/tokens.dart` — the v1.0 dark theme tokens (HSL values from `src/index.css`).
- `lib/theme/app_theme.dart` — fonts and `rtText()`: Thai always uses Anuphan with **no letter-spacing**.
- `assets/fonts/` — Anuphan 100–700, Space Grotesk, Inter, Unbounded, Instrument Serif, IBM Plex Mono (all SIL OFL), static instances so every weight renders.
- `lib/i18n/` — TH/EN from the React app's own JSON (`tool/sync_i18n.sh`), plus Flutter-only strings in `assets/i18n/overlay_*.json` that win on conflict; `{{var}}` interpolation like i18next.
