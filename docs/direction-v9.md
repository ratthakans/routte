# Direction v9 — the Route Pass pivot

Source: Pitch Deck "ROUTTE — Master Edition v9.0" (Dec 2026). This file is the
brief every product session works from.

## Decisions (2 Dec 2026)
- **Chiang Mai launch of 22 Dec 2026 is cancelled.** The member app stays closed; iOS 1.0.1 is not submitted.
- **Merchants keep a native Merchant app**, adapted to the pass model (the guest's one-time screen is still the proof; the app is the merchant's view of it).
- **Payments stay on Stripe for now** (cards; Stripe Connect payouts). Omise is a later swap; keep the payment code behind one module.
- PRs #15 (server gate + admin launch functions) and #18 (admin Launch controls) merged; #16 and #17 closed.

## Decisions (3 Dec 2026) — app returns in Flutter, site moves to Next.js
Plan: `docs/plan-flutter-app-next-site.md`.
- **Member app is rebuilt in Flutter** (iOS first, same bundle id `to.routte.app`, ships as 2.0 on go). It replaces "member app paused" and the App Clip phase.
- **A pass is bought on the web and in the app.** The web stays the no-download path (hotel QR → buy → wallet → redeem); the app is for returning users and opens the same pass.
- **routte.to moves to Next.js** and gains a Get-the-app page, Smart App Banner and Universal Links.
- The React Home redesign (PR #40) is dropped; its design (v1.0 look + current direction) goes into the Flutter Home. React member app: bug fixes only.
- **Merchant app is also rebuilt in Flutter** (decided later on 3 Dec). It keeps the v9 merchant role: see passes expected today and redemptions arriving live, with scan as fallback, plus payout statements. Its scope comes from the product review. Admin stays React (web).

## What changes

| | Today (passport-phase1) | Direction v9 |
|---|---|---|
| Product | AI writes a day route from a question; Pro subscription | Curated **Route Pass**: 4 stops in one neighbourhood, chosen by Vibe |
| Price | Free / Pro ฿249 subscription | **One-off pass ฿1,290** (store value ฿1,550); half-day 3-stop ฿890 |
| Where it's used | Native iOS app (closed until launch) | **Web, no download**: QR on hotel card / breakfast menu / creator link |
| First city | Chiang Mai, launch 22 Dec 2026 | **Phuket Old Town pilot, Q1 2027** → Chiang Mai, Hat Yai–Songkhla, Lipe |
| Sales | App Store, direct | Hotels 45% · Creators 30% · OTA (Klook/GYG) 20% · Organic 5% |
| Payments | Stripe (cards, Connect payouts) | **Stripe for now**; Omise THB later. Agent model, VAT 7% on fee only, WHT 3% on commissions |
| Redeem | Merchant scans member's Passport QR in Merchant app | **Guest shows a one-time Dynamic Redeem Screen**; merchant needs no app |
| Social | Star reviews | **Digital Guestbook** postcard notes; no stars |
| After the day | — | **Route Recap Card** (4 stamps, Vibe name) sized for IG Story |
| Drinks | — | Zero-proof only (≤0.5% ABV) — alcohol law |
| Not allowed | — | Guided walking tours (Tour Business Act); events only inside one venue |

## Unit model the product must support
- Merchant budget ฿720 per pass (avg ฿180/stop), paid **bi-weekly on actual redemptions**.
- Hotel 15% (฿193.5), Creator 5% default / 15% on own link, OTA 20%. Hotels paid **monthly**.
- Track breakage (unredeemed stops) per pass; base case 10%.

## Per product

### routte-website (routte.to) — becomes the main product
1. Vibe route pages per city/neighbourhood (3 Vibes × 4 stops, times, store value, story).
2. Checkout: buy a pass without an account (email + Omise card / PromptPay), attribution from `?ref=` (hotel, creator, OTA).
3. **Pass wallet** page from a magic link: the 4 stops in order, Google Maps deep link per stop, 30-sec story / short audio per stop.
4. **Dynamic Redeem Screen**: one-time, time-limited, animated so a screenshot can't be reused; staff watch the guest tap.
5. Digital Guestbook note after each stop; **Recap Card** image at the end.
6. Thai + English (+ ❓ Chinese / Malay for regional visitors).

### merchant-app — the merchant's side of the pass
- Keep the native Merchant app (decision). Today's view: passes expected today, each stop redemption as it happens (live), the stop's set menu, redemption history, bi-weekly payout statement.
- The guest's Dynamic Redeem Screen is the proof; the merchant app shows the same redemption arriving so staff can confirm without scanning. Scanning a pass QR can stay as a fallback.

### routte-admin — runs the marketplace
1. Route builder: city → neighbourhood → Vibe → 4 stops (time slot, set menu, store value, merchant budget).
2. Partners: hotels, creators, OTAs — referral codes, branded QR packs, commission %.
3. Orders, refunds, redemptions, breakage.
4. Payouts: merchants bi-weekly, hotels/creators monthly, WHT 3% and 50 Tawi export; VAT 7% on platform fee.
5. Guestbook moderation; curator (Taste-Maker) routes.

### routte-app (member iOS) — paused
- Phase 2 (Q2 2027) is an **iOS App Clip + Apple Pay**, not the full app.
- 1.0.1 is not submitted; the server gate keeps 1.0 closed.

### Backend (PM)
New tables: `vibes`, `route_passes` (product), `pass_stops`, `orders`, `pass_redemptions`, `partners` (hotel/creator/ota), `attributions`, `payout_lines`, `guestbook_notes`. Stripe Checkout (guest, no account) + webhook; Omise later. Redeem token service (one-time, short-lived). Reuse: venue data (`pois`), local stories (`poi_writeups`), payouts ledger ideas from `merchant_payouts`, the redemption/void logic.

## Phases
- **P0 (Dec 2026):** Chiang Mai launch cancelled; agree the data model (below); Phuket merchant and hotel list.
- **P1 (Q1 2027) Phuket Old Town:** web pass end-to-end (buy → wallet → redeem → recap), admin route builder + payouts, 12–16 merchants, 10–12 hotels, Klook/GYG listing. Target 270 passes/month within 90 days, redeem success 98%+.
- **P2 (Q2 2027):** App Clip + Apple Pay; 15–20 hotels; 500 passes/month.
- **P3 (H2 2027):** Chiang Mai Nimman–Old City, Hat Yai–Songkhla; then Koh Lipe.

## Data contract (P1) — PM owns the migration; sessions build against this

Tables (public, RLS on):
- `pass_routes` — `id`, `slug`, `city`, `area`, `vibe` (`slow_architectural` | `heritage_local` | `craft_zero_proof`), `title_th`, `title_en`, `blurb_th`, `blurb_en`, `price_thb` (1290), `store_value_thb` (1550), `kind` (`full` 4 stops | `half` 3 stops), `status` (`draft` | `live` | `paused`), `curator_partner_id` null
- `pass_route_stops` — `route_id`, `position` 1–4, `poi_id` → `pois`, `time_slot` ('09:00'), `title_th/en`, `menu_th/en` (what the guest gets), `store_value_thb`, `merchant_budget_thb`, `story_th/en`, `audio_url` null
- `partners` — `id`, `kind` (`hotel` | `creator` | `ota`), `name`, `ref_code` unique, `commission_pct`, `contact_email`, `payout_details` jsonb, `active`
- `pass_orders` — `id`, `route_id`, `buyer_email`, `buyer_name`, `locale`, `amount_thb`, `partner_id` null, `ref_code` null, `status` (`pending` | `paid` | `refunded` | `cancelled`), `stripe_session_id`, `access_token` (secret for the wallet link), `valid_from` date, `expires_at`, `created_at`
- `pass_redemptions` — `order_id`, `stop_id`, `poi_id`, `redeemed_at`, `confirmed_by` (merchant user) null, unique (`order_id`, `stop_id`)
- `guestbook_notes` — `order_id`, `stop_id`, `poi_id`, `body` (≤280), `status` (`visible` | `hidden`), `created_at`
- `payout_lines` — `payee_kind` (`merchant` | `partner`), `payee_id`, `order_id`, `stop_id` null, `amount_thb`, `wht_thb`, `period` (date), `paid_at` null

Functions:
- public: `pass_route_public(slug)` → route + stops for the sales page (live only)
- edge `pass-checkout` → Stripe Checkout session for a route (`ref` attribution), returns URL; `stripe-webhook` marks paid and emails the wallet link
- wallet (by `access_token`, no account): `pass_wallet(token)` → order, stops, which are redeemed, guestbook notes; `pass_redeem_start(token, stop_id)` → one-time code valid 90 s; `pass_redeem_confirm(token, stop_id, code)` → records the redemption; `pass_guestbook_add(token, stop_id, body)`
- merchant (signed in, owns the `poi`): `merchant_pass_today(poi_id)`, `merchant_pass_history(poi_id, from, to)`, realtime on `pass_redemptions` filtered by `poi_id`
- admin: CRUD on routes/stops/partners, `admin_pass_orders(...)`, `admin_payout_run(period)`
