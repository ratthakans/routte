# routte_core

Shared Flutter core for the Routte apps: design tokens (`RT`), bundled fonts, `rtText()` / `buildTheme()`,
TH/EN `I18n`, and the Supabase bootstrap (`Config`, `RoutteSupabase.init()`).

Used today by `apps/routte_merchant`. `apps/routte_flutter` still carries its own copies of the same files
(kept byte-for-byte compatible on purpose); it can switch by adding `routte_core: {path: ../../packages/routte_core}`
and importing `package:routte_core/routte_core.dart` — no API change needed. The core was added without touching
that app so its build is unaffected.

Fonts are declared here, so they are used as `packages/routte_core/<Family>` (the `RTFont` constants already include it).

## I18n

`I18n.load(sources: [...])` takes asset path templates with `{lang}`; later sources win on conflicts. The core's own
shared strings are `packages/routte_core/assets/i18n/{lang}.json` (`shared.*`); an app adds its own namespace.
