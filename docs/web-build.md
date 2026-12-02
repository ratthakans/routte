# The public site build (routte.to)

routte.to is two bundles built into one `dist/`:

| | Member app | Public site |
|---|---|---|
| Entry | `index.html` → `src/main.tsx` → `src/App.tsx` | `web.html` → `src/web/entry-client.tsx` |
| Build | `vite build` | `npm run build:web` (`vite.web.config.ts`) |
| Serves | the app (Capacitor, and the web fallback for app paths: the download wall, `/demo`, `/r/:id`, …) | landing, legal, `/launch`, SEO pages, `/data`, `/pass/:slug`, 404 |
| Rendering | client only | **prerendered** HTML per route × language, then hydrated |

`npm run build` runs both. `cap:sync`/`ios`/`android` still run only `vite build`, so the native apps are unchanged.

## How the public site is built

1. `vite build --config vite.web.config.ts` → client bundle into `dist/` (adds `assets/web-*.js`, `web.html`, `.vite/manifest.json`; keeps the app build).
2. `vite build … --ssr src/web/entry-server.tsx` → `dist-ssr/entry-server.mjs`.
3. `scripts/prerender.mjs` renders every route in `src/web/routes.ts` for every language it exists in to `dist/<lang>/<path>/index.html`, writes `dist/404.html`, and generates `dist/sitemap.xml` (indexable pages only, with hreflang alternates). It adds `<link rel="modulepreload">` for each page's own chunk from the manifest.

I used the standard Vite SSR prerender recipe rather than `vite-react-ssg`: that library replaces the build command and expects the whole app to be a data-router route tree with `index.html` as its only template. This repo has a 20-screen member app that must keep building for Capacitor, plus admin and merchant configs, so a second, small entry with a ~100-line script is simpler, has no new dependency, and leaves the member app untouched.

## Adding or changing a public page

Add one entry to `src/web/routes.ts` (id, path, languages, `index`, `src`, `load`). That one table drives the router, the prerender, the sitemap and the hreflang tags. The test `src/web/web.test.ts` fails if a member-app path stops being served or a public path loses its redirect.

- English-only pages list `langs: ['en']`; `/th/…` for them redirects to `/en/…`.
- Pages must be SSR-safe: no `window`/`document`/`localStorage` during render (use effects). Use router `<Link>` for public pages; use `src/web/AppLink.tsx` to link to a member-app path such as `/demo`.
- Don't import `@/integrations/supabase/client` or `framer-motion` at the top of a public page. Load Supabase with `import()` when it is needed (see `Launch.tsx`, `Landing.tsx`). Scroll-reveal uses `src/web/useReveal.ts` + `web.css`.

## Language in the URL

`/en/…` and `/th/…`. The router `basename` is the prefix, so pages keep writing `<Link to="/privacy">`. Each page's HTML carries only its own language and only the locale groups it used, inlined as JSON (`#__i18n`); there is no locale download. `PageMeta` adds the canonical, `hreflang` for each language and `x-default` (the unprefixed URL, which redirects by language).

`vercel.json` redirects `/` and the old unprefixed URLs: cookie `routte-lang` first (set by the language switcher), then `Accept-Language`, else English. Hosts `admin.routte.to` and `partner.routte.to` are excluded so their apps are untouched.

## 404

`dist/404.html` is served by Vercel with status 404 for any URL that matches no file and no rewrite. Because of that the old catch-all rewrite to `index.html` is now an allowlist of member-app paths (`vercel.json` → `rewrites`). **When a member-app route is added to `src/App.tsx`, add it to that allowlist** (the test above fails otherwise). Admin and partner hosts keep their catch-all.

## Not covered / to verify on a Vercel preview

- The redirect and rewrite rules were written to the Vercel docs but not run on Vercel (no deploy from this task). Check on a preview: `/` with and without `Accept-Language: th`, `/privacy` → `/en/privacy`, `/th/data` → `/en/data`, an unknown URL → 404, `/home` still shows the wall, admin/partner roots unchanged.
- `/pass/:slug` is a static placeholder (`src/web/pass/PassSalesPage.tsx`, noindex) until draft PR #22 is rebased onto this structure; slugs come from `src/web/pass/slugs.ts`.
- `/demo`, `/r/:id`, `/claim/:id`, `/pay-return` and the wallet stay in the member SPA (client-only, not language-prefixed).
