# Routte — backend, data and how the four products fit

*Last reviewed 2026-10-17 (keynote alignment). When a change touches data, check it against the rules
in §1 and the flows in §4; update this file in the same commit.*

## 1. The rules everything must keep

| Rule | Where it is enforced |
|---|---|
| **A venue gives up exactly 10%** — Routte's GP, only on a bill a Routte guest pays through the app. No member discount is taken from the venue; walk-ins and perk redemptions carry no fee. | `request-charge` (`discount_pct = 0`, `commission_pct` from `merchant_stripe_accounts`, fallback **10**); merchant scan screen shows bill → fee → you receive. |
| **Nothing a venue pays for affects where it appears — "money buys tools, never people".** | No paid tiers exist (`poi_subscriptions` archived); `poi_quality` scores story/host, never money; the engine's rank has no partner (`claimed`) or trending term; Explore has no sponsored rail. A future venue plan may sell tools only (insights, photography), never reach. |
| **Guests are spread, not sold.** Each venue sets its own daily Routte-guest cap or pauses today (free, no paid way around it); among equal fits, places Routte sent fewer people to this week come first. Public rule: routte.to/how-routte-chooses. | `pois.routte_daily_cap` / `routte_paused_on`, `routte_exposure()` (distinct members who started a Routte including the venue, Bangkok day); engine skips full venues and any cached day containing one; merchant Home → "แขก Routte วันนี้". |
| **Routte's own places only** (Google only tops up thin areas until curated; `OWN_POIS_ONLY=1` turns it off). | `generate-route` step 2; `swap-stop` (own `ready` pois near the stop first, Google only below 4 results; a sample Routte gets sample venues only, a real one never does); Explore reads `pois` only. |
| **Every word describing a place comes from a local; with no local story Routte stays silent — no stories are made up** (launch keynote, 2026-10-17). No story/host/tips/live signal → no description, highlights or activity at all: the engine drops any the model returns and sends a **facts card** instead — `facts: { area?, hoursToday?, category?, priceLevel? }` from data only (`pois.district` / `opening_hours` / `category` / `price_range`, plus the fact-like highlights of an interim row). The writing model is never shown interim data, and the "why" may talk only about the person and the moment. | `hasLocalKnowledge()` in the app and the engine; per-stop marker in the prose prompt; stop fields `textOrigin: 'local' \| 'interim' \| null` and `facts`; `poi_writeups.source = 'interim'` = facts-only highlights, description/activity always null (trigger `poi_writeups_interim_facts_only`). |
| **Free: 10 Routtes and 1 perk a month. Pro (฿249/month): unlimited** (to a person: a server-side ceiling of `PRO_DAILY_ROUTES`, default 60 a Bangkok day, answers `code: 'daily_limit'`). **Walk Mode is free for everyone until 31 January 2027** (Bangkok end of day), then Pro-only (`code: 'walk_pro'`). | `FREE_MONTHLY_ROUTES` (secret, default 10) in `generate-route`; `WALK_FREE_UNTIL` (secret, default `2027-01-31T23:59:59+07:00`; the app's `src/lib/walkAccess.ts` holds the same constant) — a launch-free walk is `route_generations.kind = 'walk_free'`, not counted by `reserve_route_generation()` / `my_routte_allowance()`, capped by `WALK_FREE_DAILY` (default 20); `verify_redemption` → `monthly_limit`; tier via `member_tier()` (respects `expires_at`). If metering can't run, a free member gets a retryable 503 (`code: 'retry'`) — never an uncounted day. |
| **A sample venue is never presented as a real one.** Members may see the sample catalogue while it is open, but always labelled, never with directions, never as a day to set off on. | §6. |

## 2. Products and what they touch

| Product | Reads | Writes |
|---|---|---|
| **Routte app** (`src/`, iOS `ios/`) | `pois`, `poi_live_updates`, `deals` via `member_perks()`, own `user_subscriptions`, `network_stats()`, `poi_confirmations()` | `poi_interactions`, `saved_routes`, `stop_feedback`, `trip_feedback`, `story_feedback`, `wishlist`/`picks`, `redemption_tokens` (via `issue_redemption_token`), `pos_charges` approval (via `confirm-charge`) |
| **Merchant app** (`src/merchant/`, iOS `ios-merchant/`, partner.routte.to) | own venue, `merchant_home_stats()`, `merchant_poi_analytics()`, own `deals`, `pos_charges` | `poi_story_submissions`, `update_my_place()`, `post_live_update()`, `deals` (pending), `verify/confirm/void_redemption()`, `request-charge`, `poi_claims` |
| **Admin** (admin.routte.to) | everything via `has_role(admin)` policies and `admin_*()` RPCs | curation (`pois`), `review_poi_story()`, `review_deal()`, claims, `early_access_signups`, `launch_registrations` |
| **routte.to** (Landing, /launch) | `network_stats()`, `heard_stats()` | `join_early_access()` (no direct insert), `register_launch()`, `join_waitlist()`, `launch-email` (`received`, `resend`) |

The engine (`generate-route`) runs as the service role and is the only writer of
`route_cache` / `route_generations`.

## 3. Data model by domain

**Places** — `pois` is the one table for a place. Layers: identity (name,
category, lat/lng, hours), story (`story`, `story_source`, `host_name`,
`host_role`, `since_year`), moment (`best_time`, `best_moment`, `avoid_when`),
context (`good_for`, `suggested_for`, `noise`, `price_per_person`), insider
(`order_this`, `insider_tip`), `moods`. Provenance: `source` (osm · curator ·
merchant · google_import · manual · demo), `source_ref`, `source_data`.
Lifecycle: `curation_status` candidate → ready (or passed), `is_active`.
Ownership: `claimed_by` (set when a `poi_claims` row is approved).

**Local knowledge** — `poi_story_submissions` (venue's words) is copied onto
`pois` **the moment the venue saves it** (trigger `publish_poi_story_submission`,
previous values kept in `previous`). Admin → Stories checks after the fact:
edit the live text on the place, `check_poi_story()`, or `revert_poi_story()`
(restores `previous`; newest submission only).

**Place text** — `poi_writeups` (poi_id, lang): the description, highlights
and activity the engine wrote for a place with local knowledge, reused on
every later Routte instead of re-written. Stale when the story/host/tips it
was written from change (`basis` fingerprint). Admin → Stories → Place text
edits it; an edited row is `locked` and never overwritten. `source`: engine ·
admin · **interim** (facts-only highlights by `curate-city` — kind, area, daily
hours, price — with description and activity null, basis `interim:v2`; the
AI-written v1 notes were cleared to facts on 2026-10-17. Feeds only the stop's
`facts` card while the place has no local knowledge; the engine's first text
from a local replaces it). Readable by anyone who can read the place ("Writeups
follow their place" policy) — Explore reads it directly. The day-specific
words (why, chapter, bridge) are still written per Routte. `poi_live_updates` expire on their own
(crowd 2h, others 8h; sold-out removes the venue from new routes).
`story_feedback` (did it match?) → `poi_confirmations()` → "confirmed by N".

**Catalogue curation** — `curate-city` (x-maint-secret) turns a city's OSM
candidates into own places: category quotas, Google match within 150 m with a
similar name, bar of rating ≥ 4.0 / ≥ 15 reviews / a photo (below it
`poi_quality` < 25 would drop the place anyway), interim facts (no model call), then
`curation_status = 'ready'`, `is_active`. Outcome per row in
`source_data.curate.status` (activated · unmatched · below_bar · closed ·
duplicate · error); one run at a time and counters in `curate_runs`
(`curate_lease()` / `curate_finish()`, service only). Photos are Google's,
through `place-photo` (no key on the client), until replaced by our own.
Chiang Mai's First 300 ran from the temporary cron `curate-chiang-mai`, which
unschedules itself when done. With the OSM pool exhausted, **mode `discover`**
tops up the buckets furthest behind quota (bars, markets, museums, crafts,
viewpoints, parks) from Places Text Search inside the same 8 km circle: skips
anything already in `pois` (place_id, or ≤ 60 m with a similar name), same bar,
same facts-only interim text, inserted as `source = 'google_import'`
(`source_data.curate.discovered`). It stops at the target (300 active real
places), when its queries run out, or at 120 Google calls in all (temporary
cron `curate-chiang-mai-topup`, run key `Chiang Mai:discover`). **Mode
`refresh`** (daily cron `refresh-chiang-mai-places`, run key
`Chiang Mai:refresh`) keeps Google content no older than 30 days (Google's
terms; place_id excepted): Place Details with a minimal field mask for active
places whose `source_data.google.fetched_at` is missing or > 30 days, updating
rating / reviews / hours / Google-derived price / proxied photo (never an own
upload, never story fields) and the interim facts; permanently closed →
inactive (`passed`, curate status `closed`), temporarily closed → inactive and
re-checked weekly; inactive rows past 30 days keep only the place_id.
`curate_runs.state` holds non-counter progress (`curate_finish_job()`).

**Sample stories** (2026-10-17) — so the team, the launch audience and early
users can imagine a finished place, **mode `samples`** (temporary cron
`curate-chiang-mai-samples`, run key `Chiang Mai:samples`, ≤ 320 Claude
Sonnet 5.5 calls) writes one Thai + English SAMPLE per active real place with
no local story: generic to the kind of place, from facts only (no names,
years, prices, specific dishes, awards, life or health claims — validator in
`curate-city/sample.ts`, one retry, else `sample_skip`). It lives **only** in
`pois.source_data.sample_story` (via `curate_set_sample()`, which refuses a
place with any real story column), never in story / host / tip columns, so
`heard_stats()`, `hasLocalKnowledge()`, ranking and the writing model never
see it. **Labelling rule:** a sample is shown only under a place's facts card
(StopModal, ActiveTrip, Explore — `components/SampleStory.tsx`), dashed and
muted behind "ตัวอย่างเรื่องเล่า · ยังไม่ได้มาจากร้านนี้" / "Sample story · not
from this place yet" + "Replaced once our team hears the real story from the
place"; never where a real story exists, never on shared links. First 300
shows it beside the editor with "Use as starting draft"; saving refuses a field
left word for word as the sample.

**Routes** — `generate-route` → `route_cache` (shared, 72h, keyed
`v5:city::transport::daypart::interests::mood::lang::stops[::live:…]`; skipped
for own words, Walk Mode, "Make another") and `route_generations` (metering).
`refresh_hot_route_cache()` (hourly cron) re-warms popular v5 keys, proving
itself with `x-maint-secret` from the vault; it is the only caller allowed a
fresh day without a member — together with `seed_hot_routes()` (cron
`seed-hot-routes`, 06:30–06:55 Bangkok), which warms the 24 default Chiang Mai
days (th/en × morning/afternoon/evening × walk/car × 4/6 stops, no interests
or mood) unless still fresh for 36h. `discover_cache` (Google discovery) keeps
24h. Saved in `saved_routes`, shared via
`share_route()` (strips private fields server-side, refuses sample cities) /
`get_shared_route()`.

**Members** — `profiles`, `user_roles` (admin · user · demo),
`user_subscriptions` (tier `free|pro`, provider apple · stripe · routte100 ·
referral · qa). `member_tier()` is the single answer to "is this member Pro".
Routte 100 invitations grant Pro to 31 January 2027 (`_grant_routte100_pro`, until `2027-02-01 00:00+07`; `protect_granted_pro` keeps store
expiries from wiping it).

**Perks** — `deals` (draft → pending → published by admin), audience via
`required_badges` / `deal_badge_overrides` over `badges` (only tier badges are
active now). Redemption: member QR (`redemption_tokens`, single use, short
expiry) → merchant `verify_redemption()` (daily limit per perk, monthly limit
for free) → `confirm_redemption()`; unconfirmed rows are voided after 15 min by
cron. `redemptions` is the record.

**Payments (scan-to-pay)** — `request-charge` (merchant) creates a pending
`pos_charges` row: `amount = bill`, `commission_amount = bill × 10%`,
`net_amount = bill − commission` → member approves in the app →
`confirm-charge` charges the saved card into Routte's Stripe balance →
`payout-merchants` (nightly) transfers each venue's summed `net_amount` to its
connected account and stamps `payout_id` → `merchant_payouts`. Refunds
(`refund-pos-charge`) only before payout. `reconcile-pos-charges` and
`expire-stale-pos-charges` (cron) clean up stuck rows. Stripe's processing fee
is paid by Routte out of its 10%.
`confirm-charge` marks a row `failed` only on a definite no (a PaymentIntent in
`requires_payment_method` / `requires_action` / `canceled`, or a 400/402/404);
a 409, 5xx, timeout or crash after the call leaves it `charging`, and reconcile
finds the PaymentIntent by `metadata['charge_id']` (written off as
`no_payment_intent` after 30 min if Stripe has none). `payment_intent.succeeded`
also revives a `failed`/`declined` row (never refunded/disputed).
`charge.refunded` / `charge.dispute.created` → `refunded` / `disputed` with net 0;
already paid out (or a partial refund) → amounts kept and `needs_review = true`,
which payout-merchants skips. The Stripe webhook endpoint must subscribe to
both events.

**Signals** — `poi_interactions.action`: shown · viewed · routed · picked ·
wishlisted · visited · skipped (+ legacy affiliate_click). The app logs all
seven; `merchant_home_stats()` groups them into discovered / added / arrived /
saved for the venue.

**Launch** — night of Saturday 19 December 2026 at One Nimman, Chiang Mai
(`launch_events` 'cm-2026' `starts_at` 18:30 Bangkok; the table has no venue
column); Routte opens to everyone in Chiang Mai on 22 December. "Heard X / 300"
on routte.to reads `heard_stats(p_city default 'Chiang Mai')` →
`{city, heard, target: 300, places}` (heard = active non-sample places with a
story / host / insider tip / order this / best moment).
`early_access_signups` (Routte 100), `waitlist`, and launch night:
`register_launch()` → a ticket with a private `checkin_code` (QR =
routte.to/launch?t=code) → the guest follows it via `launch_ticket(code)` →
admin confirms (seats vs `launch_events.capacity`) and publishes time /
programme / dress / travel in `launch_events` → the door scans with
`launch_check_in(code)`. Emails (`launch-email`) are built but off until
RESEND_API_KEY / RESEND_FROM are set. `register_launch` is rate limited before
anything else and answers an existing address with `{ok, already:true}` only;
the ticket link goes to the stored address via `launch-email` `resend`.
**Data product** — `snapshot_market_report()` (weekly cron)
→ `data_report_snapshots`, served by `data-api` with `data_api_keys`; the raw
`_market_intelligence_compute()` is service-only.

## 4. Security model

- RLS on every table. Public reads: active `pois` (non-demo unless
  `can_see_demo()`), published perks through `member_perks()`, and the counters
  `network_stats()` / `heard_stats()` / `poi_confirmations()`.
- Writes from the public are functions that check the caller themselves
  (`auth.uid()`, venue ownership via `claimed_by`, `has_role('admin')`).
- Internal jobs (`refresh_*`, `void_stale_redemptions`, cache counters, market
  compute/snapshot) are revoked from anon/authenticated — cron and edge
  functions run as owner/service role.
- Never `supabase db push` (see README): apply one file with
  `db query --linked -f`, then record it in `supabase_migrations.schema_migrations`.
  Regenerate `src/integrations/supabase/types.ts` (`supabase gen types
  typescript --linked --schema public`) after every schema change.
- Members read only their own `profiles` row. The card fields
  (`stripe_customer_id`, `stripe_default_pm_id`, `stripe_card_last4`) are set
  only by the service role (trigger `guard_profile_billing_fields`):
  `confirm-charge` charges whatever card the member's row names.
- `saved_routes.is_exemplar` / `quality_score` feed every member's prompt, so
  only admins and the service role set them (trigger
  `guard_saved_route_curation`). Text that reaches the writing prompt is the
  app's vocabulary only; a traveller's own words travel as `brief`, which is
  never cached and never saved as place text.
- Fresh Routtes are for signed-in members. `reserve_route_generation()` counts
  and records a generation under a per-member lock before any paid call, and
  the engine deletes the reservation if no day comes of it.
- Internal secrets are compared in constant time (`_shared/auth.ts`).
  `PUSH_SECRET` guards send-push, push-nudges, maintenance and reconcile;
  `payout-merchants` has its own `PAYOUT_SECRET` (header `x-payout-secret`,
  vault `payout_secret` for the cron) and accepts the shared one only while
  `PAYOUT_SECRET` is unset. Admin checks from a service-role client read
  `user_roles` (`has_role()` pins `_user_id` to `auth.uid()`).
- Every Google-backed function (generate-route fresh days, swap-stop,
  discover-pois, recompute-route, geocode-address, reverse-geocode) needs a
  verified signed-in user (`auth.getUser`), not just the shipped anon key.
  Rate limits key users by that verified id and IPs by `cf-connecting-ip`
  (`_shared/rate-limit.ts`, `_request_ip()` in SQL). Venue-written text reaches
  the writing prompt only inside `<venue_text>` delimiters, capped.
- Errors returned to callers are fixed codes/messages; detail goes to the logs.
- Money: a charge that reached Stripe (`stripe_payment_intent_id` set) is never
  cancelled or expired from the till — reconcile / the webhook settle it. A
  refund claims its charge (`refunding`) before calling Stripe, so a payout
  can't transfer the same money. Stripe/Apple webhooks only change the
  subscription row they are about (`provider` + `provider_subscription_id`).
- User data cascades with the account (FKs to `auth.users`); money records
  (`pos_charges`) keep the row with `member_id` set to null, and a venue with
  charges or payouts can't be deleted.
- Security headers for all three sites live in the root `vercel.json` (each
  Vercel project builds from the repo root; a `vercel.json` inside `dist*/` is
  ignored and was being served publicly). The admin host also gets a CSP.

## 5. Archive

Removed features' tables live in the `archive` schema (not exposed by the API):
communities, community_admins, corporate_accounts, events, event_rsvps,
nomad_presence, waves, base_stints, work_spots, city_intel, concierge_messages,
poi_photos, pos_payment_method_clones, content_reports, user_blocks,
poi_subscriptions. Their functions were dropped. Restore one with
`alter table archive.<t> set schema public;`.

## 6. Sample catalogue (was: demo catalogue)

300 fictional venues, `source = 'demo'`, city `Demo Chiang Mai`
(`scripts/demo-seed/README.md`).

**Open to members as a labelled preview** while the First 300 are curated
(decided 2026-09-25). One switch: `app_flags.preview_catalogue` (read by
`can_see_demo()` and the app) plus the engine secret `PREVIEW_CATALOGUE`
(`0` = closed). Closed, it goes back to admin/demo accounts only.

What keeps a made-up place from being taken for a real one:
- the app shows a banner on Home, Explore and every sample Routte, and a
  "ตัวอย่าง" chip on every sample venue (`SampleNotice.tsx`);
- no directions to a sample venue, and a sample Routte can't be started;
- Walk Mode, perks and the perks map always use the real city
  (`realLocation()` in `lib/cities.ts`);
- members can opt out ("ใช้สถานที่จริงแทน" / Account → ร้านตัวอย่าง), which
  `useSampleCatalogue` respects (`previewOptOut` in the store).

## 7. Known gaps

- Member-facing Routte counter: `my_routte_allowance()` mirrors the engine's
  `FREE_MONTHLY_ROUTES` (10) — change both together.

- `vibe_performance` no longer receives data (its writer belonged to a removed
  screen); the admin chart shows history only.
- A refund after payout needs a transfer reversal — refused for now, handled by
  hand. A payout whose transfer call failed mid-flight keeps its charges and
  says "unknown outcome" in `failure_reason`: check Stripe (metadata
  `payout_id`) before marking it.
- Market snapshots before 2026-10-02 were computed with k=1 and are never
  served; history restarts from the first k=5 snapshot.
- Launch registration is limited per network (20 per 10 minutes, counted
  before the lookup); the `already: true` answer still says an address is
  registered (it no longer carries the ticket number).
- `maintenance` runs daily (cron `maintenance-daily`, 03:30 Bangkok): expired
  route/discover cache, rate_limits older than a day, redemption_tokens a day
  past expiry, plus the poi_quality / trends refreshes.
- `pois` still has `verified` (admin-set trust flag, used in ranking) and
  `priority_score` (unused, always 0).
