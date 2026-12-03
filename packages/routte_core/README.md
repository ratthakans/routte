# routte_core

Shared Flutter core for the Routte apps: design tokens (`RT`), bundled fonts, `rtText()` / `buildTheme()`,
TH/EN `I18n`, and the Supabase bootstrap (`Config`, `RoutteSupabase.init()`).

Used by `apps/routte_merchant` and `apps/routte_flutter`. A change here reaches both apps, so run
`flutter analyze` and `flutter test` in each.

Fonts are declared here, so they are used as `packages/routte_core/<Family>` (the `RTFont` constants already include it).

## I18n

`I18n.load(sources: [...])` takes asset path templates with `{lang}`; later sources win on conflicts. The core's own
shared strings are `packages/routte_core/assets/i18n/{lang}.json` (`shared.*`); an app adds its own namespace. `i18n.list(key)` / `context.trList(key)` read a JSON array of strings.
