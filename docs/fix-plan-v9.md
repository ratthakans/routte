# Fix plan v9 — review of every product (2 Dec 2026)

Read-only review of `passport-phase1` @ d3a64db across the member app, Merchant app,
routte.to, admin and backend, judged against [direction-v9.md](direction-v9.md).
Draft PRs #20 (merchant), #21 (admin), #22 (website) were built on the v1 contract and
must be re-pointed at contract v2 (step 1.1) before they leave draft.

Owner key: **PM** = shared backend / `src/lib` / `src/i18n` / config · **WEB** routte-website ·
**MER** merchant-app · **ADM** routte-admin · **APP** routte-app.
Severity: P0 = security, money or a public promise that is false now · P1 = fix before
Phuket goes live · P2 = polish / cleanup.

---

## Phase 0 — safety, money, false promises (this week, before any pass work merges)

| # | Sev | Owner | What | Where | Fix |
|---|---|---|---|---|---|
| 0.1 | P0 | PM | An internal secret (`rp_a7Fq…`) is hard-coded in git, and 2 SQL functions + 3 cron jobs still use the literal. If prod `PUSH_SECRET` still equals it, anyone with repo access can call `curate-city` (AI/Google spend), `send-push`, `maintenance`, `payout-merchants`. | `migrations/20260705100000_push.sql:48`, `…140000_buddy.sql:68`, `20260710120000_…:86,95`, `20260711130000_…:39` | Rotate (`scripts/rotate-internal-secrets.sh`), redefine `notify_redemption_confirmed`, `wave()` and the 3 jobs to read `vault.decrypted_secrets`; `payout-merchants` accepts `PAYOUT_SECRET` only. **Needs your OK (prod).** |
| 0.2 | P0 | PM | Cron jobs spend AI/Google money or run every 5–15 min with no traffic on a Free-plan project. | live `cron.job` | Unschedule: both 15-min matview refreshes, `refresh-hot-routes`, `seed-hot-routes`, `refresh-chiang-mai-places`, all `curate-chiang-mai*`, `push-weekend-nudge`, `push-stale-route`, `weekly-market-snapshot`, `expire-stale-pos-charges`, `reconcile-pos-charges`, `void-stale-redemptions`. Keep `maintenance-daily`, `cleanup-web-vitals-daily`, `payout-merchants-nightly` (until 2.x). **Needs your OK (prod).** |
| 0.3 | P0 | WEB | `/launch` still takes registrations for the cancelled 19 Dec night; Event LD says scheduled; landing links to it 4×. | `Launch.tsx:23-40,148,330`, `Landing.tsx:351,628,677,699` | Turn into a cancellation notice (keep `?t=` lookup), `EventCancelled`, drop from sitemap; PM emails ticket holders. |
| 0.4 | P0 | WEB | Site-wide copy, meta, OG and JSON-LD promise "opens 22 December" and Pro ฿249; Routte 100 promises launch invites. Same on all 5 SEO pages (FAQ LD feeds Google false answers). | `index.html:17-55`, `components/seo/copy.ts:5-8`, `landing.*` keys, `Landing.tsx:279-283,572-598` | Neutral "coming to Phuket Old Town in 2027" copy; remove dates, pricing section, Routte 100 form, Android waitlist, App Store blocks; `/data` off nav + `noindex`. |
| 0.5 | P0 | ADM | Deleting a venue is a client hard delete that cascades into charges, Stripe accounts, deals, redemptions, stories (and future pass stops/payouts). | `pages/Admin.tsx:494-496` | Archive only (`is_active=false`); FKs to `pois` from money tables → `RESTRICT`. |
| 0.6 | P0 | ADM | Opening the member gate is one click + `confirm()`; v9 says it stays closed. | `AdminLaunchControls.tsx:105-111` | Type-to-confirm ("OPEN"), banner "launch cancelled (v9)". |
| 0.7 | P0 | PM | `stripe-webhook` marks an event processed before handling it; a crash mid-way loses the event on retry. | `functions/stripe-webhook/index.ts:55-67` | Status on `billing_events`; skip only `done`. |
| 0.8 | P1 | MER | Two fast taps on "Request charge" send two charges; the second burns the token and shows "failed" while #1 is pending → staff re-charge. | `MerchantScan.tsx:173-218,376` | In-flight ref, disable synchronously, ignore late replies. (Live Stripe flow — fix even though v9 retires it.) |
| 0.9 | P1 | PM | `app_min_versions` created without RLS in the new migration (anon could write on a fresh DB; prod state unknown). | `migrations/20261202090000_admin_launch_controls.sql:7` | Enable RLS + public select policy; writes via admin RPC only. Check prod. |
| 0.10 | P1 | PM | Local tests fail on Node 26 (CI uses 20); `npm run lint` fails (≈300 errors, mostly `any`). | repo | `.nvmrc` = 20 + `engines`; lint baseline (`--max-warnings`) and fix the real bugs it hides (`useRouteStore.ts:400,420`, missing deps in `ActiveTrip.tsx:124`, `ClaimPoi.tsx:72`, `AddStopSheet.tsx:70`). |
| 0.11 | P1 | WEB | Support / legal contact is a personal Gmail on a site that will take payments. | `legal/Support.tsx:38`, `legal/DataTerms.tsx:64` | Company address, legal entity name, registration/VAT line. **Needs your details.** |

## Phase 1 — foundations every product builds on (before #20–#22 leave draft)

### 1.1 Data contract v2 (PM) — replaces the contract in direction-v9.md
- One naming set: `pass_routes`, `pass_route_stops`, `pass_orders`, `pass_redeem_codes`, `pass_redemptions`, `partners`, `partner_payout_accounts`, `guestbook_notes`, `payout_runs`, `payout_lines`. Drop the other names from the doc.
- **Money in integer satang** (`*_satang bigint`) everywhere; Stripe/Omise take satang; 15% of ฿1,290 and WHT 3% produce fractions.
- `pass_orders`: `paid_at`, `stripe_payment_intent_id`, unique `stripe_session_id`, `refunded_satang`, status adds `expired`; snapshot `partner_commission_pct/satang`; store **`access_token_hash` only** (raw token goes out once in the email); `valid_from`/`expires_at` on Asia/Bangkok dates.
- `pass_redeem_codes` (`order_id`, `stop_id`, `code_hash`, `expires_at` 90 s, `used_at`) — confirm consumes atomically.
- `pass_redemptions`: snapshot `merchant_budget_satang`; status `confirmed`/`voided` (refund after redemption); unique (`order_id`,`stop_id`); RLS select for the venue owner via `pois.claimed_by` (realtime filter on `poi_id`).
- `pass_route_stops`: unique (`route_id`,`position`); check 4 stops for `full`, 3 for `half`; route price/value is the source of truth, stops carry their share.
- `partner_payout_accounts` (bank details) admin-only, split from `partners`.
- `payout_lines`: `vat_satang`, `payout_run_id`, unique (`payee_kind`,`payee_id`,`order_id`,`stop_id`); breakage is a view.
- `guestbook_notes`: unique (`order_id`,`stop_id`); token-called RPCs rate-limited (`consume_rate_limit`).
- `stripe-webhook`: route on `metadata.kind='pass_order'`; handle `checkout.session.completed`, `async_payment_succeeded/failed` (PromptPay) and `expired`; `charge.refunded` looks up `pass_orders`.
- `admin_actions` audit table written by every admin RPC (gate, roles, refunds, payouts, deletes).

### 1.2 One way to do each thing (PM)
- `_shared/payments.ts` (createCheckout, refund, transfer, verifyWebhook) — the 8 functions that call `api.stripe.com` directly move onto it; Omise later is one file.
- `_shared/email.ts` — `send-email`, `launch-email` and the wallet-link email share it; emails are sent server-side (no client-built HTML, see 2.ADM).
- `_shared/http.ts` — one `json()`/CORS/error shape `{error, code}`; `requireUser` in every function (9 still roll their own); `clientIp()` in `log-web-vital`.
- Project URL in cron/trigger bodies read from vault, not hard-coded.
- Regenerate `src/integrations/supabase/types.ts` (16 tables missing) → removes most `as any`.

### 1.3 Web stack for a site that sells (WEB + PM)
- The SPA serves only `index.html` to crawlers and link previews. **Prerender** the sales pages (`/`, per-city/Vibe route pages, legal) — `vite-react-ssg` keeps the current code; Astro/Next is the alternative. Wallet/redeem stay client-side and `noindex`.
- Sales and wallet pages must not ship the member-app bundle (today ~300 KB gz before Landing): separate entry, lazy locales/namespaces, no supabase/framer on first paint.
- Language in the URL (`/th/…`, `/en/…`) + hreflang + `x-default`; real 404 status; generated sitemap.
- Hero LCP: no fade on the h1, 800w hero (~40 KB) with `fetchpriority`.

### 1.4 One UI system across products (PM sets rules, each owner applies)
- **Safe area:** one utility set — top `pt-[env(safe-area-inset-top)]` on every sticky/fixed header and banner; bottom `pb-[max(1.25rem,env(safe-area-inset-bottom))]` on every sheet, fixed bar and CTA; scroll content padded by nav height + inset. Known misses: `MapsStatusBanner.tsx:22`, `Explore.tsx:594`, 10 bottom sheets (APP); `ManualEntry.tsx:46`, `MerchantScan.tsx:439,496`, `pb-24` pages (MER); SEO shell header (WEB).
- **Inputs 16px** (`text-base`) everywhere — iOS zoom (`Home.tsx:273`, `Explore.tsx:323`, `SupportChat`, `PostTripFeedback`).
- **Tap targets ≥ 44px**, actionable text ≥ 12px (icon buttons `w-8/w-9`, Generating cancel, merchant counter controls).
- **No raw English errors**: map error codes → i18n keys (Auth, Generating, Upgrade, merchant `describe()`/toasts, UpdateRequiredWall).
- **Confirmations** via the shared AlertDialog, not `window.confirm`.
- One page-header component per app (admin uses 3 styles today).
- Thai `InfoPlist.strings` for camera/location prompts; `arm64` not `armv7` (both iOS apps).

## Phase 2 — product rework on contract v2

### WEB — Route Pass site (rebase #22)
- Sales page per route (prerendered, Product/Offer LD ฿1,290), wallet, Dynamic Redeem Screen, guestbook, Recap Card — reuse from the member app: `PassportQR` countdown/mint/backoff, `RedemptionWinSheet`, `lib/shareImage` + `TripRecapCard`, `lib/openMaps`, `StoryCard`, `lib/invokeFn`, `useOnline`/OfflineBanner (move them to `src/lib`/`src/components/shared` first, PM).
- Pass Terms (agent model, refunds, expiry, zero-proof, no guided tours) before checkout goes live.
- `SharedRoute` and wallet: `PageMeta` with `noindex`; accessible TH/EN toggle, heading order, focus ring, contrast on 8–11px text.
- Retire: Routte 100, First 300 counter, Android waitlist, Pro pricing, 90/10 money section, `/chiang-mai-live`, `/data` (parked), AppOnlyWall → redirect to `/`.

### MER — Merchant app on passes (rebase #20)
- Home = Passes today + live redemption feed (reuse the realtime + 3 s poll pattern from `awaitChargeResult`) + big set-menu card; History; bi-weekly statement from `payout_lines`.
- Retire perks, DealBuilder, badges; card charge / Stripe Connect / refunds behind the payments module and a flag.
- Fix: error + Retry states (`MerchantPlace.tsx:48,117`, `getMyDeals`/`getBadgeCatalog`/`searchPois` returning `[]`), offline queue keeps `at` and a visible "needs attention" list, deals cached for offline, keyboard over the charge CTA, forgot-password, support + delete account reachable from Register (5.1.1(v)), Thai leaks, `useMyVenue` on react-query, `MerchantScan.tsx` (567 lines) → `useCharge` hook.
- Offline pass confirms must carry a timestamp and dedupe server-side on (`order_id`,`stop_id`).

### ADM — marketplace admin (rebase #21)
New IA, 6 sections / ~12 screens:
1. **Today** — passes sold/redeemed, redeem success %, failed redeems, payouts due.
2. **Catalogue** — Routes (builder) · Venues (POIs + stats + claims) · Stories (one editor, used everywhere).
3. **Sales** — Orders (refund server-side) · Redemptions & breakage.
4. **Partners** — Hotels / Creators / OTAs (ref codes, QR packs, commission) · Leads.
5. **Money** — Payout runs (merchants bi-weekly, partners monthly, WHT 3%, 50 Tawi export, VAT on fee) · Legacy POS (read-only).
6. **Community & settings** — Guestbook moderation · App gate · Admins (role RPC with audit + last-admin guard) · Web Vitals · Audit log.
- Retire: Routte 100, Launch night, First 300, Field kit (unless made city-generic), Live now; park Support chat, Deals, Market Intel, Reviews tab.
- Fix: server-side email for deal review (`AdminDeals.tsx:67-93`), atomic story save (`AdminStories.tsx:189-191`), single admin check (`AdminApp` only), paging with counts instead of `limit(200/300)`, stale-response guards (or react-query), debounce realtime reloads, city parameter instead of hard-coded Chiang Mai, shared header.

### APP — member app (paused until the App Clip, Q2 2027)
- No new features. Do: move the reusable pieces above into shared modules (with PM), fix the lint bugs in 0.10, and keep the build green.
- App Clip prep later: associated domains (`applinks:`/`appclips:`), Apple Pay (real-world service, no IAP), verify the real WebView origin before relying on it (`capacitor.config.ts:8-17`).
- Map tiles from public OSM (`RouteMap.tsx:48`, `PerksMap.tsx:67`) break OSM's policy — switch to a keyed provider before any public use.

## Phase 3 — cleanup (after Phuket P1 is live)
- **Functions retire:** `generate-route`, `curate-city`, `refresh-taste-profile`, `structure-story`, `create-checkout` (subscriptions), `revenuecat-webhook`, `create-card-setup-session`, scan-to-pay set (`request/confirm/cancel-charge`, `reconcile-pos-charges`, `refund-pos-charge`) once `pos_charges` history is exported, `data-api`, `push-nudges`, `recompute-route`. **Merge** `geocode-address` + `reverse-geocode` → `geo`.
- **Tables freeze → export → drop:** subscriptions, route caches/generations, deals/redemptions/tokens/badges, referrals, data-API tables, and the nomad-era tables no code uses (`base_stints`, `city_intel`, `communities`, `events`, `nomad_presence`, `waves`, `work_spots`, …). `merchant_payouts` → `payout_lines`.
- **Client:** remove unused deps (`ai`, `@ai-sdk/*`, `streamdown`+plugins, `motion`, `papaparse`, `nanoid`, `cmdk`, `embla`, `vaul`, `react-day-picker`, `date-fns`, `react-resizable-panels`, `input-otp`, `react-hook-form`, `use-stick-to-bottom`) and the 34 unused `components/ui` files; delete AI-flow pages, dead redirects, SEO "AI planner" pages.

## Decisions needed from you
1. Phase 0 prod changes: rotate the secret (0.1) and unschedule the cron jobs (0.2).
2. Web stack: prerender the current Vite app (recommended) or move the site to Astro/Next.
3. Legal entity name, company support email, VAT/registration line (0.11, pass Terms).
4. Do the real `pos_charges` (Stripe scan-to-pay) rows need keeping for accounting before the scan-to-pay set is retired?
