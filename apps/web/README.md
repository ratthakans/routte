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

## First-load JS (gzip, modern browser, measured from the built HTML)
`/en` 153 KB · `/en/privacy` 144 KB · `/en/app` 150 KB · `/en/pass/<slug>` 152 KB · wallet 152 KB (redeem and recap load when opened) (Vite site's `/`: 86 KB).
Floor for any App Router page: React DOM 72 KB + Next client 49 KB + runtime/layout ~8 KB ≈ 129 KB. The rest is the page itself and lucide icons (~9 KB).
Already done: i18next + react-i18next replaced by a 1 KB provider (-22 KB); nothing loads Supabase, framer-motion or the locale files up front; the ~39 KB
`noModule` polyfill chunk is never fetched by modern browsers. Going below ~130 KB would mean leaving the App Router (Pages Router or the Vite site).

## Operator details and selling
Routte starts as an **individual** (บุคคลธรรมดา, sole proprietor with a Thai commercial registration). **This repository is public: no operator value is
ever written in a file.** `src/web/operator.ts` reads them at build time from `NEXT_PUBLIC_OPERATOR_*` variables (set on Vercel, or in the ignored
`.env.local`): `KIND` (`individual` default | `company`), `NAME`, `ADDRESS`, `COMMERCIAL_REG_NO`, `TAX_ID`, `SUPPORT_EMAIL`, `DBD_NO`, `DBD_MARK_URL`.
- individual: display name, commercial registration number (ทะเบียนพาณิชย์), address, optional support email. No company tax ID, **no VAT line**,
  receipts are called "ใบเสร็จรับเงิน / Receipt" (`receiptTitle()`), never a tax invoice. Backend/email receipt templates must use the same words.
- company: legal name, tax ID, address (VAT line shown).
- `dbd`: DBD Registered registration number (+ optional mark image URL), shown in the footer only when filled.
`SUPPORT_EMAIL` is the individual's support email, else `hello@routte.to`. When the chosen kind's required variables are set, `OperatorBlock` shows them in the footers,
legal pages and wallet and checkout can open; until then no operator text appears anywhere and `/<lang>/pass/<slug>` shows the route with "Coming soon" and an
email-me-when-it-opens field (the app's `join_waitlist`, tagged `pass:<slug>`). A preview can run Stripe test mode before that with `NEXT_PUBLIC_CHECKOUT=on` (build-time); `?mock=1` runs the sample flow.

## Catalogue, sample route and flags
- Routes are data: `/<lang>/pass/<slug>` is ISR (5 min) over `pass_route_public(slug)`; a slug that exists in the backend renders on first request
  (admin-built routes don't 404), an unknown one is a real 404. The landing's route picker reads `pass_routes_public()` (a list RPC that **does not exist yet**:
  it should return the live routes in the `pass_route_public` shape); until then `NEXT_PUBLIC_PASS_SLUGS=a,b` lists the live slugs.
- The sample route (`/<lang>/pass/sample`) shows only with `?mock=1`, labelled "Sample route"; it is never painted first and never reachable without the flag.
- Flags (build-time, all off): `NEXT_PUBLIC_APP_LIVE=on` (Smart App Banner, "Get the app" links, "Open in app", the App Store button; set when app 2.0 is in the store),
  `NEXT_PUBLIC_RESEND_LINK=on` (the "send my link again" form; set once `pass_resend_link` is deployed), `NEXT_PUBLIC_CHECKOUT=on` (preview Stripe test mode).
- Legal copy (Terms, Privacy, Support) is website-only (`src/i18n/web/*.json`, `legal.*`), **a draft for the owner and the accountant to approve**: 30-day validity,
  multi-day use, closed venue = substitute or refund that stop, full refund within 14 days if nothing was redeemed (unredeemed stops refunded within 14 days),
  then unused stops lapse. The seller line comes from the operator variables.

## Attribution, offline, redeem
- `?ref=` is captured on every page (`Analytics` → `captureRef`): **first touch wins, 30-day window** (a later link only counts after the window lapses). The checkout
  sends it with the order; shares carry it. The raw partner code is no longer shown to guests (a display name needs a lookup RPC that doesn't exist yet).
- The wallet keeps the last copy of a pass it fetched in `localStorage` and opens from it when the request fails (no signal); redeem still needs a connection.
- The redeem screen holds a screen wake lock while open.

## Chinese (pass pages only)
`/zh/pass/<slug>`, `/zh/pass/w/<token>` and the wallet's language toggle. Strings in `src/i18n/web/zh.json` are **machine-drafted and need a native review**
(`_meta.status`; `src/web/zh.test.ts` checks coverage and placeholders). Route titles/menus/stories come from the backend, which has th/en only, so they show in English.
Terms and Privacy stay Thai/English (the sales page says so and links to the English ones). Staff cards stay Thai-first.

## OTA voucher hand-off
`/<lang>/pass/redeem-voucher`, behind `NEXT_PUBLIC_OTA_HANDOFF` (off, 404). It only composes an email to support; the backend needed for real issuance is in `docs/ota-voucher-contract.md`.

## Environment
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (same project as the app); the other variables and the Vercel settings are in `docs/vercel-apps-web-setup.md`. Without them the pages still render;
the First 300 counter, ticket lookup and /data form simply don't reach a backend.
