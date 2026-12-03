# routte.to on Next.js (`apps/web`)

The public site (landing, legal, SEO pages, /data, /launch, the pass pages) as a Next.js App Router app.
It replaces the Vite prerender in `src/web` at the domain cutover (`docs/web-cutover.md`); until then both exist and
the Vite site stays the live one.

```bash
cd apps/web
npm install
npm run dev        # http://localhost:3100
npm run build && npm start
```
Use Node 20+. Vercel: a separate project, Root Directory `apps/web`, framework Next.js.

## How it is built
- `src/app/[lang]/…` — one folder per page, statically generated for `/th` and `/en` (`generateStaticParams`, `dynamicParams=false`).
  `src/app/global-not-found.tsx` is the real 404. `sitemap.ts` / `robots.ts` come from `src/web/routes.ts`.
- `src/views/**` are the Vite site's pages, copied with `'use client'`. They still say `<Link to="/privacy">`:
  `src/compat/react-router-dom.tsx` maps that to `/<lang>/privacy`, so the markup (and the look) is unchanged.
- `src/components/seo/PageMeta.tsx` renders `<title>/<meta>/<link>` with React 19 hoisting (canonical, hreflang, og).
- Strings: `src/i18n/locales/*.json` (a copy of the app's) and `src/i18n/route-groups.json` — which top-level groups each
  page needs. `WebShell` sends only those, in the page's language. When a page starts using a new group, add it there.
- Language redirects (`/`, old URLs) live in `next.config.ts` (`redirects()`), the same rules as the Vite site's `vercel.json`.
- Thai is never letter-spaced (`web.css`, `ThaiSafe`).

## Pass pages
- `/{th,en}/pass/<slug>` — sales page, prerendered per slug in `src/web/pass/slugs.ts` with the sample as first paint, then the live route
  (`pass_route_public`) replaces it. Email + name → `pass-checkout` → Stripe → `/pass/w/<token>?paid=1`.
- `/pass/w/<token>` — wallet, redeem screen, guestbook, recap. Unprefixed on purpose (the purchase email and Stripe use it). Every token is
  rewritten to one static shell (`next.config.ts`), the token is read in the browser, and the route is `no-store`, `noindex`, `no-referrer`.
  Language: saved choice → device → English, switched in place.
- `?mock=1` runs the whole flow on sample data (no backend). `src/lib/pass.ts` is the only code that talks to Supabase.
- Stripe test mode needs the edge function's `SITE_URL` secret to be the preview's origin, so the success URL lands back on the preview.

## Analytics, vitals, security headers
- `src/lib/analytics.ts` writes `analytics_events` rows like the app (session id, first-touch UTMs); `pass_*` events use it. `src/lib/webVitals.ts`
  samples 20% of visits to `log-web-vital`. Both load after the page is idle. The wallet path is reported as `/pass/w/:token`, never with the token.
- Headers (`next.config.ts`): the Vite site's set, incl. `Content-Security-Policy-Report-Only` (script-src also allows inline: Next hydration scripts).
  The wallet route is `no-store`, `noindex`, `no-referrer`.

## First-load JS (gzip, modern browser)
React DOM 72 KB + Next client 49 KB + runtime 4 KB is the floor for an App Router page (~125 KB); the rest is the page, lucide icons and the small
i18n provider. Dropping i18next/react-i18next saved 22 KB. `next build` also emits a ~39 KB `noModule` polyfill chunk that modern browsers never fetch.

## Environment
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (same project as the app); `APPLE_TEAM_ID` (Universal Links file), optional `AASA_PATHS`, `NEXT_PUBLIC_APP_SCHEME` (default `routte://pass/w/`). Without them the pages still render;
the First 300 counter, ticket lookup and /data form simply don't reach a backend.
