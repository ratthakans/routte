# Product review: all four products vs Direction v9 (3 Dec 2026)

Read-only review of every flow in Routte App, Merchant App, Routte Admin and routte.to. Each product was checked for three things: fit with the new direction (Route Pass ฿1,290, Phuket Old Town pilot Q1 2027, web and app purchase, Flutter apps, individual seller), simplicity, and business impact.

Code reviewed:
- trunk `origin/passport-phase1`
- Flutter `origin/app/flutter-a1`
- Next.js `origin/claude/next-b6`

## The common thread

1. **The pass core is good everywhere.** Buying, the wallet, the Dynamic Redeem Screen and the guestbook follow v9 in the web, the Flutter app, the merchant Today view and the admin route builder.
2. **Everything around the core still sells the old product.** The landing page, app Home, merchant Home and admin Today still show the old product: AI routes, Chiang Mai, Pro, scan-to-pay, Passport perks and Stripe Connect. Most of the work ahead is removing things, not building them.
3. **The money edges are missing.** These are:
   - a fallback redeem when the guest's phone fails
   - void and refund clawback
   - payout totals with bank details
   - the individual-seller tax mode
   - pass terms
   - resending a lost link

   The pilot can't run cleanly without them.
4. **Attribution leaks.** The hotel `ref` is captured only on `/pass/*` and never expires. Recap and redeem shares carry no link or ref. The app has no analytics. Hotel (15%) and creator (5–15%) commissions depend on fixing this.

## Routte App (member, Flutter rebuild)

| Flow | Fit | Note |
|---|---|---|
| First open / sign-in | partial | Sign-in wall before any value; no Terms/Privacy link |
| Home → generate | **conflicts** | Chiang Mai default, Phuket "soon", Pro counter, both main buttons are dead ends |
| Route → map → walk | conflicts | Walk Mode becomes Pro on 31 Jan 2027, mid-pilot |
| Explore / Passport | conflicts | Sample catalogue, perks, tiers, scan-to-pay |
| Pass wallet → redeem → guestbook | **fits** | Same RPCs as web, offline and not-found states, ~3 taps a stop |
| Recap | missing in Flutter | The growth loop is lost in the app |
| Deep links | partial | No AASA live, https-only email link, one token per device, passes not tied to the account |
| Profile / delete account | missing in Flutter | App Review blocker (5.1.1(v)) |
| Analytics | missing | Can't measure the 98% redeem target or app vs web |

**P0**
1. Make Home pass-first: Phuket Old Town Vibes, "My pass" and buy. Remove the Chiang Mai default, Pro and the dead buttons.
2. Make the app open the buyer's pass:
   - publish the AASA file
   - add a `routte://pass/w/` link to the email
   - add "Open in app" on the web
   - add "My passes" by account email
3. Add an offline wallet cache and a support contact on redeem errors.
4. Add Flutter analytics that match the web events.
5. Add delete account, Terms and Privacy.
6. Remove the Walk Mode Pro cutoff.

**P1**
- Recap in Flutter, with a route link and `?ref`.
- In-app buy that keeps the first-touch ref.
- Min-version and launch gate.
- Staff line in i18n.
- Choose Google Maps or Apple Maps on purpose.

**P2**
- Decide whether AI routes, Explore and Passport stay, then scope A2/A3 to what survives.
- Drop the "Trip Pass ฿199" and Pro naming.

**Don't port**
- Pro, RevenueCat and Trip Pass.
- Scan-to-pay, perk wins and Passport tiers.
- The Chiang Mai catalogue and city list.
- AI generation as the Home hero, at least for the pilot.

## Merchant App (Flutter rebuild, Workstream C)

| Flow | Fit | Note |
|---|---|---|
| Today (pass redemptions) | fits | Core view works |
| Fallback when the guest's phone fails | **broken** | "Scan passport" opens a payment charge; manual entry needs a Deal. Neither writes `pass_redemptions` |
| Home | conflicts | ~60% legacy (Deals, Insights, Capacity, Live update) |
| Money / statement | misleading | False "payout blocked" Stripe Connect banner; WHT −฿0 and VAT lines |
| Alerts | missing | No push, no sound, no wake lock |
| Mock data | risk | `autoMock` fallback can show fake redemptions in production |
| Staff access | risk | One owner login shared by staff can refund and delete the account |

**P0 (React now, carried into Flutter)**
1. Backend RPC `merchant_pass_redeem(poi_id, pass_ref)` with `confirmed_by`, plus a code/QR fallback screen.
2. Strip Home to Today.
3. Remove Stripe Connect, refunds and the banner.
4. Fix the statement tax lines after the accountant confirms.
5. Push and sound.
6. Turn mock data off in production.

**Flutter shape**
- Two tabs, Today and Money, plus a Settings gear.
- Venue assigned by admin, with an invite link.
- Drop Deals, DealBuilder, Insights, LiveUpdate, Capacity, Place, scan-to-pay and Stripe Connect.
- Share a core package with `routte_flutter`: tokens, fonts, Supabase client, i18n.

| Phase | Time | Scope |
|---|---|---|
| F1 | ~2 wk | Today: realtime with poll fallback, wake lock, offline cache |
| F2 | ~1.5 wk | Fallback redeem (needs the backend RPC) |
| F3 | ~1.5 wk | Money tab: bi-weekly statement, ฿720 budget lines |
| F4 | ~1 wk | Push edge function + device tokens, sound, biometric unlock, TestFlight |
| F5 | later | Void/dispute, staff PIN, receipt PDF |

## Routte Admin (stays React)

**P0**
1. **Seller tax mode.** Partner WHT is off for an individual seller. `AdminPartners.tsx:15` currently defaults to `is_juristic: true`.
2. **Payouts.** Totals per payee, with merchant and partner bank details in the CSV.
3. **Corrections.** Admin void and manual redemption.
4. **Refunds.** Claw back the commission on a refund.
5. **Today.** Pass KPIs on Today, replacing the legacy tiles in `AdminToday.tsx`.
6. **Support.** Resend the wallet link.
7. **Audit and access.** Audit route saves and partner edits. Stop direct client writes to `pass_orders` and `payout_lines`.
8. **Legacy screens.** Hide the legacy nav, the Launch controls and Market intel.

**P1**
- Breakage and partner sales reports. The `pass_breakage` view is unused.
- Full-channel P&L in the route builder. It currently shows margin before the hotel 15% only.
- Guestbook moderation.
- Atomic route save (`passApi.ts:231-242`).
- A late-redemptions run.

**P2**
- 50 Tawi / PND forms.
- QR packs for hotels.
- Curator and audio fields.
- Merging duplicates.

**Bugs**
- The refund toast shows the cumulative amount.
- "Use sample data" is available in production.
- The "Pause it to change them" banner is misleading.

## routte.to (Next.js)

| Flow | Fit | Note |
|---|---|---|
| Landing → pick a route | **conflicts** | Still "AI writes your day", Chiang Mai, Passport, 90/10 split; CTA goes to `/demo`; no link to any pass |
| Hotel QR `?ref` → buy → wallet | fits | Email + Stripe, ref reaches checkout; buy button only at the very bottom |
| Wallet → redeem → guestbook → recap | fits | Post-redeem overlay uses old "You saved ฿400 / perk" copy; shares carry no link or ref |
| Route pages | **broken** | `dynamicParams = false` with only the sample slug, so every admin-built route 404s |
| Sample route | risk | Made-up venues shown with no label if the live fetch is empty |
| Smart App Banner | conflicts | Sends paying guests to the gated 1.0 app mid-funnel |
| Terms / Support / Privacy | **conflicts** | Nothing about the pass, yet the sales page says "refunds follow our Terms" |
| Bad token / lost link | partial | Goes back to the AI landing; no resend |

**P0**
1. Make route pages data-driven: ISR on `pass_route_public` with `dynamicParams` on.
2. Show the sample only with `?mock=1`.
3. Write the Pass Terms and align Support and Privacy with them. The terms cover:
   - seller identity
   - validity and multi-day use
   - a closed venue
   - refunds and breakage
4. Rewrite the landing page around the pass, with a route picker.
5. Hide the Smart App Banner until 2.0 is live.
6. Use pass wording after redeem, and share the route URL with the buyer's ref.

**P1**
- A sticky "Buy · ฿1,290" button.
- A FAQ that explains a set menu is not credit.
- Capture `?ref` on every page, with a 30-day window and a decided first-touch or last-touch rule.
- Show the partner's name, not the raw code.
- Offline wallet cache and wake lock.
- Resend link.
- PromptPay.
- Noindex `/launch`, the AI SEO pages and `/how-routte-chooses`.

**P2**
- Chinese.
- OTA voucher → wallet hand-off for the Klook/GYG 20% channel.
- 404 polish.
- Fire `pass_sales_viewed` on the coming-soon page.

## Shared backend work (PM; migrations and deploys only on go)

| Item | Used by |
|---|---|
| `merchant_pass_redeem(poi_id, pass_ref)` with `confirmed_by` | Merchant fallback |
| Admin void / manual redeem RPC + audit | Admin, Merchant F5 |
| `pass_resend_link(email)` (rate-limited) | Web, App, Admin |
| `my_passes()`, by account email | App |
| Push trigger on redemption + device tokens table | Merchant F4, App A3 |
| Commission clawback lines on refund | Admin |
| Seller tax mode (individual: no WHT/VAT lines) | Admin, Merchant statement |
| `routte://` link in the wallet email; AASA published | App, Web |

## Decisions for the user

1. **Pro, AI routes, Explore and Passport.** Keep them, or cut them for the pilot? The recommendation is to cut them now and decide again after the pilot. This sets the scope of A2/A3.
2. **Hotel ref attribution.** First-touch or last-touch, with a 30-day window? The recommendation is first-touch, because the hotel brought the guest.
3. **Payment methods.** Should PromptPay be on at launch? Alipay and WeChat Pay are for later.
4. **Accountant.** Confirm WHT/VAT treatment for an individual seller before the statement and tax mode ship.
