# Cutover: routte.to from the Vite site to Next.js (`apps/web`)

> Setting up the project and moving the domain: follow [vercel-apps-web-setup.md](vercel-apps-web-setup.md). Where the two
> differ, that file is current.

A checklist, not a script. **Nothing here is done by merging.** Merging to the trunk auto-deploys the current `routte-app`
project, and the new site only goes live when the domain is moved in step 5. That step waits for the user's go.

Background: `docs/plan-flutter-app-next-site.md` (Workstream B), `docs/web-build.md` (today's Vite site), `apps/web/README.md`.

## 0. What is being replaced, and what is not

| Host | Today | After |
|---|---|---|
| `routte.to`, `www.routte.to` | Vercel project `routte-app` (Vite: prerendered public pages in `dist/{en,th}/…` + the React member app as fallback) | New Vercel project `routte-web` (`apps/web`, Next.js) |
| `admin.routte.to` | Vercel project `routte-admin` | **unchanged** |
| `partner.routte.to` | Vercel project `routte-merchant` | **unchanged** |

The Vite `routte-app` project stays (not deleted) until the rollback window closes (step 8). The React member app is not part of
the new site: pages it served on the web today need a decision (step 2).

## 1. Before anything: prerequisites (all must be true)

- [ ] PRs #42 (B1), #43 (B2), #44 (B3) merged to the trunk. (Merging does not deploy the new site: it is a separate project.)
- [ ] Vercel project `routte-web` created: Git repo `ratthakans/routte`, **Root Directory `apps/web`**, framework Next.js, Node 20.x,
  production branch = the trunk. No domain on it yet (it has its `*.vercel.app` URL).
- [ ] Environment variables on `routte-web` (Production **and** Preview):
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the same values as `routte-app`'s `VITE_SUPABASE_*`),
  the rest are listed in `vercel-apps-web-setup.md` A3. The Apple Team ID (`MYNF6Z8PY6`) is a constant in the AASA route.
- [ ] Operator set on Vercel as `NEXT_PUBLIC_OPERATOR_*` variables, never in git (individual by default: name, commercial registration number, address,
  optional support email and DBD number; names in `vercel-apps-web-setup.md` A3). Checkout stays off until the required ones are set. Support email default `hello@routte.to` confirmed as a real mailbox.
- [ ] The pass Terms / Privacy / Support text approved by the owner and the accountant; Chinese strings (`src/i18n/web/zh.json`, machine-drafted) reviewed.
- [ ] Apple's official App Store badge (`GetApp.tsx`); at least one live route in the backend (the landing picker and route pages come from it).
- [ ] `NEXT_PUBLIC_APP_LIVE`, `NEXT_PUBLIC_RESEND_LINK`, `NEXT_PUBLIC_OTA_HANDOFF` left off unless their backends and the app 2.0 listing are ready.
- [ ] Terms of Service cover pass purchases (validity, refunds, seller) and the refund line on the sales page matches them.
- [ ] Backend: the `pass-checkout` function's `SITE_URL` secret is what the live site will be (`https://routte.to`). For preview testing it must
  point at the preview origin instead; switch it back before step 5 (it is read at checkout, so it is a one-line secret change, no deploy).
- [ ] Supabase Auth redirect URLs / CORS allow the new project's origin if any public page signs people in (none does today).
- [ ] Stripe: the webhook endpoint is a Supabase function, not the site, so nothing to change; confirm Checkout success/cancel URLs from the
  function resolve on the new host (`/pass/w/<token>?paid=1`, `/<lang>/pass/<slug>`).

## 2. Decide what happens to the old app-only URLs

The Vite project still answers these today (the SPA, or the download wall). The new site does not have them. For each, pick **redirect** or **keep a Next page**:

| Old URL | Today | Suggested |
|---|---|---|
| `/demo`, `/r/:id`, `/claim/:id` | React SPA | **Decided (PM, 3 Dec): stay in the current React SPA for now.** The cutover must keep serving them from the old project (see "Keeping the SPA paths" below) |
| `/pay-return` | old member checkout return | redirect to `/<lang>` |
| `/auth`, `/home`, `/profile`, `/passport`, `/explore`, … (all member paths) | download wall | redirect to `/<lang>/app` |
| `/welcome` | landing | already `301 → /` in `next.config.ts` |
| `/chiang-mai-live` | → `/launch` | already `301 → /launch` |

Decide, then add the redirects to `apps/web/next.config.ts` (`redirects()`) in a PR **before** the switch. Use `permanent: true` once happy; keep `307` until the first week is clean.
Already handled in `next.config.ts`: `/` and the old unprefixed public URLs → `/th|/en` (cookie `routte-lang`, then `Accept-Language`, then English); English-only pages from `/th/…`.

### Keeping the SPA paths (`/demo`, `/r/:id`, `/claim/:id`)

Because these stay in the Vite SPA, the domain cannot simply move wholesale. Two ways, pick one before the switch:

1. **Rewrite from the new project (recommended):** in `apps/web/next.config.ts` add `rewrites()` with `beforeFiles` entries sending `/demo`, `/r/:id`, `/claim/:id` (and the SPA's asset paths for them) to the old project's `*.vercel.app` URL. The SPA's own routing then works behind `routte.to`. Check CORS/CSP and the SPA's relative asset URLs; test every path on the preview first.
2. **Split by path at the edge:** keep `routte.to` on `routte-app` and route the public pages to the new project (Vercel microfrontends-style routing). More moving parts; only if 1 proves brittle.

Either way the AASA file lists only `/pass/w/*` (+ `/th`, `/en` forms), so `/r/:id` links open in the browser, not the app, until routte-app asks for them.

## 3. Preview test (on the `routte-web` preview URL)

- [ ] Every page in `src/web/routes.ts` renders in both languages; `/th/x` for English-only pages redirects to `/en/x`.
- [ ] `curl -sI` the redirects: `/`, `/privacy`, `/pass/phuket-old-town-slow` with `Accept-Language: th` and with cookie `routte-lang=en`.
- [ ] Unknown URL → HTTP **404** with the designed page.
- [ ] `/sitemap.xml` lists every indexable page in each language with hreflang; `/robots.txt` points at it.
- [ ] `/.well-known/apple-app-site-association` → 200, `application/json`, no redirect, real Team ID.
- [ ] Smart App Banner shows on iPhone Safari; the App Store button and QR open the app page.
- [ ] **Pass, Stripe test mode, whole path:** sales page → email → Checkout (test card) → back on `/pass/w/<token>?paid=1` (pending → paid) → redeem a stop → "I’m with staff" → slide → live proof screen (clock running) → guestbook → recap. Then the same from the emailed link on a second device.
- [ ] Wallet link responses: `Cache-Control: private, no-store`, `X-Robots-Tag: noindex`, `Referrer-Policy: no-referrer`.
- [ ] Lighthouse / WebPageTest on `/en` and `/en/pass/<slug>` on a throttled phone: LCP, JS size (B1 note: first-load JS is larger than the Vite site's).
- [ ] CSP: the live site sends `Content-Security-Policy-Report-Only` (see root `vercel.json`); the Next site sends none yet. Add the same policy to `next.config.ts` (allow `connect-src` the Supabase URL, `frame-src` Stripe) and watch reports before enforcing.
- [ ] Analytics: `pass_*` and page events are a no-op on the Next site. Wire them (or accept the gap) before the switch.

## 4. Freeze and announce

- [ ] No further merges to the trunk touching `src/web`, `src/pages` public pages or `vercel.json` during the window, so the two sites don't drift.
- [ ] Lower DNS TTL on `routte.to` / `www` to 300 s at least 24 h ahead (only if the DNS is managed outside Vercel).
- [ ] Pick a low-traffic time. Have the rollback commands below open.

## 5. The switch (needs the user's go)

In the Vercel dashboard (or via the Vercel MCP/API), in this order:

1. `routte-web` → Settings → Domains → add `routte.to` and `www.routte.to`. Vercel will say the domain is on another project: choose **move**.
   (Or first remove them from `routte-app`, then add to `routte-web`.) Both serve the site directly, as today: the app claims `applinks:www.routte.to`, and Apple does not follow redirects for the association file.
2. Wait for the certificate to be issued (usually under a minute); `curl -sI https://routte.to/en` should now be served by `routte-web` (`x-vercel-id`, and `x-powered-by` absent).
3. Run the verification block in step 6 immediately.
4. Do **not** touch `admin.routte.to` or `partner.routte.to`.

## 6. Verify live (first 15 minutes)

- [ ] `https://routte.to/` → 307 to `/th` or `/en`; `/en`, `/th`, `/en/app`, `/en/launch`, `/en/privacy` → 200.
- [ ] `https://routte.to/nope` → 404.
- [ ] Old URLs from step 2 redirect as decided; a handful of old indexed URLs (`/privacy`, `/terms`, `/chiang-mai-day-trip-ai`) land on `/en/…`.
- [ ] `https://routte.to/.well-known/apple-app-site-association` (and `www.`) and Apple's validator (`app-site-association.cdn-apple.com/a/v1/routte.to`) return the file.
- [ ] A real purchase with a live card (refund it) from a phone: email arrives with a `https://routte.to/pass/w/…` link; with the app installed the link opens the app.
- [ ] Search Console: submit `https://routte.to/sitemap.xml`; check Coverage next day. `admin.`/`partner.` unaffected.
- [ ] Supabase logs / Vercel logs: no spike of 404s or 500s.

## 7. After

- [ ] Leave the 307 redirects for a week, then flip to 301.
- [ ] Remove the Vite public entry (`src/web`, `vite.web.config.ts`, `web.html`, `scripts/prerender.mjs`, public rewrites in `vercel.json`) and the website copies of strings only after the rollback window; update `docs/web-build.md` to point to `apps/web`.
- [ ] Restore DNS TTL.
- [ ] `routte-app` (Vite) project: keep, parked without domains, for the rollback window; then archive. The React member app's future is decided separately (Flutter replaces it).

## 8. Rollback

Trigger: checkout broken, wallet links failing, 5xx above a few percent, or the wrong content live.

1. Vercel → `routte-web` → Domains → remove `routte.to`/`www`; `routte-app` → Domains → add them back (they re-attach in about a minute). Because `routte-app` was never changed, it is exactly as before.
2. Re-run the step 6 checks against the old site (`/en/`, `/privacy` redirect, `/home` wall).
3. Wallet links already emailed keep working on both sites (same path, same RPCs).
4. If a purchase was in flight: the order lives in Supabase, the email is sent by the webhook, nothing depends on which site served Checkout. Check `pass_orders` for `pending` older than 15 minutes and let `pass_housekeeping` expire them.

Rollback window: keep the old project and its settings untouched for at least 14 days after the switch.

## Open items blocking the go (from B1–B3)

- Vercel project for `apps/web` and its env vars (not created: linking the repo makes every push deploy).
- routte-app to register the `routte://pass/w/<token>` scheme (Team ID and AASA paths are settled).
- Company name, tax ID, support email, refund wording, Apple badge artwork.
- The `/demo`, `/r/:id`, `/claim/:id` rewrite to the old SPA (step 2) built and tested.
- Analytics and CSP on the Next site: see B5.
