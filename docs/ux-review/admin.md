# Admin back-office — UX/UI and flow review (direction v9)

Scope: the standalone admin (`admin.routte.to`, `src/admin/` + `src/pages/Admin*.tsx`), every sidebar screen, Launch controls and the four Route Pass screens, plus six operator jobs.

## How this was reviewed (read this first)

- Ran locally with `npx vite --config vite.admin.config.ts` and captured at **1440×900** and **1024×768**.
- I can't sign in, so I used a **throwaway local copy** (never committed) of draft PR #21's branch merged with PR #24, with the login guard skipped in dev and the Supabase URL pointed at a dead address (`127.0.0.1:9`) so nothing touched production.
- **What that means for the evidence:**
  - Route Pass screens (Route builder, Partners, Pass orders, Pass payouts) ran on #21's sample-data mode, so I clicked through jobs (a)–(d) for real.
  - Every other screen rendered its chrome only; its data call failed, so you see loading spinners or "Failed to fetch". Those screens, the Overview POI table, archive (e) and story moderation (f) are judged **from the code**, and marked *(code)*.
  - The "Failed to fetch" toasts in screenshots are an artefact of the dead backend, not a finding.
- Screenshots: `docs/ux-review/img/admin/`.

## 1. Overall verdict

The admin is a **solid single-operator tool for the Chiang Mai curation job** — good moderation screens, honest error handling, sensible confirmations on the risky buttons. It is **not yet a marketplace console**. For v9 it has three structural problems:

1. **Navigation is a 21-item flat list** mixing three eras of the product (Chiang Mai launch, Stripe-direct payments, Route Pass). Six of the items are dead or duplicated under v9.
2. **No page is built the same way.** Headers, gutters, widths and empty/error states differ screen to screen (section 4).
3. **Money screens have no audit trail and no "mark paid".** Refunds and payouts are one-click actions with no reason, no history and no ownership.

## 2. Verdict per screen

| Screen | Verdict | Note |
|---|---|---|
| Login | OK | Clean. No password reset, 2FA or lockout message visible. Fine for 2 people, worth 2FA before money moves. |
| Overview · POIs | Needs work *(code)* | Has its **own tab bar** (Overview / POIs / Reviews / Users) inside a sidebar item: two navigation systems. KPIs are hard-wired to `LAUNCH_CITY = 'Chiang Mai'`. POI table loads everything client-side, no paging. |
| The First 300 | Retire or reframe *(code)* | Chiang Mai curation; Phuket needs the same tool. Make it city-driven. |
| Field kit | Retire/merge *(code)* | Chiang Mai field-visit kit; overlaps First 300. |
| Stories | Good *(code)* | Four tabs, search, "Looks right / Edit / Take down" with a note to the venue, paging via "more". Best screen in the app. |
| Venue Claims | Fine *(code)* | Approve/reject, no confirm and no reject reason. |
| Live now | Fine *(code)* | Ends a wrong signal; no search. |
| Routte 100 | Retire *(code)* | Early-access invites for the cancelled launch. |
| Launch controls | Good, needs v9 framing | Banner and type-to-confirm are in PR #24. Single-purpose; a cancelled launch makes most of it moot. |
| Launch night | Retire *(code)* | Event for the cancelled 22 Dec launch. |
| Perks & Deals | Fine *(code)* | Tabs Pending/Published/Paused/Rejected, reason field. Becomes "merchant perks" at best in v9. |
| Redemptions | Retire/merge *(code)* | Old Passport redemption anomalies; overlaps Pass orders. |
| Payouts (old) | Retire *(code)* | Stripe-direct "scan-to-pay" desk. **Sits next to "Pass payouts"; easy to open the wrong one.** |
| Support Chat | Fine *(code)* | Live threads. No assignee, no status (open/closed), no order link. |
| Leads Inbox | Keep, rename *(code)* | Waitlist + venue requests, CSV export. |
| Analytics / Market Intel / Web Vitals | Keep, low priority | Analytics shows "Session expired or unauthorized" with a "Log in again" button on failure (good error state). Not pass-aware. |
| **Route builder** | Good start, 4 gaps | See job (a). |
| **Partners** | Good | See job (b). |
| **Pass orders** | Good start, thin | See job (c). |
| **Pass payouts** | Thin, one bug | See job (d). |

## 3. Operator jobs

### (a) Build and publish a Phuket route with 4 stops — verdict: works, but long and blind

Path: Route builder → **New route** → fill header (9 fields) → for each of 4 stops pick a venue, time, two prices, 2 titles, 2 menus, 2 stories → **Save & go live**. One page, about 45 inputs, ~3 screens of scrolling. Screenshots: `job-a-new-route.png`, `job-a-edit-route.png`.

1. **Where an operator gets lost**
   - The margin panel (price / store value / budget vs cap / left after merchants) is **above the stops, so it scrolls out of view** while you type the numbers it summarises. Sticky it.
   - New stops all default to `09:00`, ฿400, ฿180; nothing nudges you to change them. Every stop looks "done" when it isn't.
   - Errors only appear as a **toast at the bottom right** (e.g. "Slug: lowercase letters, numbers and dashes only"), far from the field and gone in seconds. In the screenshot it is the only hint why *Save & go live* did nothing. Show inline errors and a checklist.
   - No preview of what the guest sees (`routte.to/pass/<slug>`), no "copy link".
   - Venue picker only searches by name; no map, no "already used in another route" hint, and no check that the venue is open at the chosen time slot.
   - TH/EN fields have no "translate" aid or completeness indicator; a half-Thai route can go live.
2. **Dangerous actions:** *Go live* is guarded by logic (4 stops with venues, budget ≤ cap) but has **no confirm**; *Pause* confirms. Editing a **live** route silently changes what paying guests were sold (stops are replaced wholesale on save). Needs "this route has N active passes" warning, or versioning.
3. **Table (route list):** no search, filter by city/status, or sort; fine for 3 routes, not for 30. No count of passes sold per route.
4. **Consistency:** see section 4.
5. **Missing:** duplicate-route, "preview as guest", per-stop opening-hours check, margin by channel (hotel 15% / creator 5% / OTA 20%), audit of who changed a live route.

### (b) Add a hotel partner and get its QR link — verdict: good, 4 clicks

Path: Partners → **New partner** → Kind=Hotel (commission pre-fills 15%) → Name, Ref code → Save → **QR** → pick route → **Print** / **Copy link**. Screenshots: `job-b-new-partner.png`, `job-b-qr.png`.

1. **Lost?** Little. Ref code is typed by hand (must be unique, upper-case); suggest one from the name. The QR panel opens **below the list**, off-screen when the list is long.
2. **Dangerous:** editing `commission_pct` changes future payouts with no warning and no effective date. Deactivating a partner (`active` off) does not say what happens to links already printed in hotel rooms.
3. **Table:** no search, no sales/commission totals per partner, no "last sale". The list can't tell a hotel with 0 sales from a star one.
4. **Visual:** print layout is just the card; no logo, no "Scan to…" copy, no A5/table-tent sizing.
5. **Missing:** branded QR **pack** (one PDF per hotel), partner statement view, partner login/portal (v9 pays hotels monthly; they will ask), contract/WHT details beyond a free JSON.

### (c) Find an order and refund it — verdict: fast, but the money step is bare

Path: Pass orders → type email → **Refund** → confirm. Screenshot: `job-c-orders-list.png`. The confirm names the buyer and amount and warns when stops were already redeemed: *"Refund ฿1,290 to tom@example.com? 1 stop(s) were already redeemed. This returns the money on Stripe and ends the pass."* — good copy.

1. **Lost?** The **Refund button sits on the row**, one mis-click from the confirm; and the **row click expands** it. In my run a scripted click on the wrong row's Refund hit Tom instead of Anna, which is exactly the slip a tired operator makes.
2. **Dangerous:** refund is **full only**, no reason field, no refund of a partially redeemed pass at a pro-rata amount, no record of *who* refunded and *why*. It also should say what happens to **partner commission and merchant payouts already queued** for that order.
3. **Table:** search (email, name, ref, id) and status filter work. **Missing:** total count, date range, paging (capped at 200), sort, export, filter by partner/route/"unredeemed and expiring". No breakage view even though v9 tracks breakage (10% base case).
4. **Visual:** rows are cards, not a table, so scanning 100 orders is slow.
5. **Missing:** resend wallet link (the most common support ask), extend `expires_at`, change email, link to the Stripe payment, link to the support thread.

### (d) Run a payout period and export it — verdict: runs, but not safe to pay from yet

Path: Pass payouts → pick a date → **Run period** → confirm → read lines → **Export CSV**. Screenshots: `job-d-payouts-empty.png`, `job-d-payouts-run.png`.

1. **Lost?** The period is a **free date field** ("period starting 2026-12-01"): nothing says merchants are bi-weekly and hotels monthly, or what the end date is. Re-running a period is allowed and only the confirm hints it rebuilds.
2. **Dangerous:** no "mark as paid", so there's no line between *calculated* and *actually transferred*; a re-run could change numbers after money has gone out. No lock.
3. **Table:** the merchant rows show the **raw venue id (`poi-1`)**, not the venue name. This is a bug in my #21 (partners resolve to names, merchants don't). No grouping by payee, no per-payee subtotal, no VAT 7% on the platform fee, no Tawi-50 (WHT certificate) export, which v9 explicitly lists.
4. **Visual:** summary tiles are good (Merchants / Partners gross / WHT / Already paid).
5. **Missing:** per-payee statement (PDF/CSV), paid-at/ref per batch, bank details view, period lock, reconciliation against Stripe payouts.

### (e) Archive a venue — verdict: right idea, hidden *(code)*

(Landed in draft PR #24.) Path: Overview · POIs → POIs tab → find the venue → archive icon (or click the status badge). Archive asks to confirm; unarchive doesn't.

1. **Lost?** The action is an icon with a tooltip. After archiving, the row stays in the list as "Archived" with no filter to hide or show archived venues.
2. **Dangerous:** archiving a venue **that is a stop in a live route** isn't blocked or even warned. That would break a sold pass. Needs "used by N routes / M active passes" check before archiving.
3. **Table:** search and type filter exist; **no status filter** (active/archived/candidate), no paging, the whole `pois` table is loaded in the browser.
4. **Missing:** bulk archive, "why archived" note, who/when.

### (f) Moderate a story — verdict: the best flow in the admin *(code)*

Path: Stories → "Published · to check" tab → read → **Looks right** / **Edit** / **Take down** (with a note the venue sees). The page flags marketing-sounding copy. Paging by "more" with totals.

1. **Lost?** No. Tabs are clear; counts per tab would help.
2. **Dangerous:** *Take down* has no confirm but is reversible through the note flow; acceptable.
3. **Table:** search, paging with totals, empty state ("Nothing new since the last check").
4. **Missing for v9:** Guestbook notes (new, `guestbook_notes`) have **no moderation screen yet**, the fix-plan lists it; curator "Taste-Maker" routes also need a review queue. Add Guestbook as a fifth tab here.

## 4. Cross-cutting findings

**Headers and layout (1440).** Three styles: an orange mono *eyebrow* + large title (Stories, Deals, Support), a smaller title + subtitle with right-aligned controls (Analytics), and my pass screens' small title. Content starts at three different x-positions (≈256, 280, 320 px) because pages add their own padding on top of the shell's `px-5 py-6`, and my pass pages use `max-w-4xl` which leaves the right third of a 1440 screen empty. `AdminShell` already accepts `title`/`subtitle`/`actions`; **no page uses them.** See `stories-1440.png`, `analytics-1440.png`, `pass-routes-1440.png`.

**Buttons.** Orange primary, outlined secondary: consistent. But destructive buttons are plain outline or a ghost icon (trash), never red, so *Refund*, *Take down*, *Reject* look identical to *Edit*.

**Errors and empty states.** Mixed: a red inline message + Retry (Launch controls), "Session expired or unauthorized — Log in again" (Analytics), a perpetual spinner when the call fails (Stories, Deals, Support in my dead-backend run), toast only (several). Pick one: inline error card + Retry, toast for action results only. See `launch-controls-1440.png`, `analytics-1440.png`, `stories-1440.png`.

**Sidebar at 1024×768.** The nav is 21 items; the bottom four (Leads Inbox, Analytics, Market Intel, Web Vitals) fall below the fold and scroll inside the rail (Web Vitals is half-cut even at 1440×900) (`pass-routes-1440.png`). On a laptop, operators never see them.

**Confirmations.** `window.confirm` / `prompt` everywhere (native, unstyled, untranslatable, blocked in some embedded contexts). Fine for now; the two money actions deserve a proper dialog showing amount, payee, effect.

**Access.** One role (`admin`). A 2-person ops team will want a **finance** role (refund, payout) vs **content** role (routes, stories), and every money action written to an audit log.

## 5. What's missing for a 2-person ops team

1. A **Today** home: new orders, passes expiring in 7 days, refund requests, stories to check, claims pending, payout due date. (The current Overview is a Chiang Mai POI dashboard.)
2. An **audit log** (who refunded/paused/edited a live route/changed a commission, when).
3. **Alerts** for ops: redemption failure rate, route paused/sold out, payout run overdue.
4. **Search everywhere** by email/order id/ref code from one box.
5. **Partner statements** and a monthly close checklist (run → review → mark paid → export Tawi 50 → VAT).
6. **Support ↔ order link** (open the buyer's order from a chat; resend wallet link).
7. A **role split** and 2FA.

## 6. Proposed sidebar for v9

Group, collapse, and show 8 items by default:

```
TODAY
  Today                      (new home: queues + counts)
MARKETPLACE
  Routes                     (Route builder)
  Orders                     (Pass orders, incl. refunds, breakage)
  Partners                   (hotels · creators · OTAs, QR packs)
  Payouts                    (merchants bi-weekly, partners monthly, WHT/VAT/Tawi)
PLACES & CONTENT
  Venues                     (POIs, archive, claims)
  Stories & Guestbook        (stories, write-ups, guestbook notes, taste-maker routes)
  Perks                      (deals review)
SUPPORT
  Support                    (chat + leads + venue requests)
INSIGHTS
  Analytics                  (funnel by channel, breakage, redeem success, Web Vitals, Market)
SYSTEM  (collapsed)
  Launch controls · Live signals · Users & roles · Audit log
```

Retire from nav: Routte 100, Launch night, Field kit, The First 300 (fold "curation by city" into Venues), Redemptions (→ Orders), legacy Payouts (read-only under System until Stripe-direct data is archived).

## 7. Recommendations

Priority: **P0** = before real money moves, **P1** = Phuket pilot, **P2** = after. Effort: **S** ≤ 1 day, **M** 2–5 days, **L** > 1 week.

| # | Pri | Eff | Recommendation |
|---|---|---|---|
| 1 | P0 | M | Add an **audit log** (table + admin RPC wrapper) for refund, payout run, route status/edit, commission change, venue archive, gate changes. Show it per order/route. |
| 2 | P0 | S | **Payouts: add "Mark paid"** with date/reference, lock a period once any line is paid, and show merchant **names** (fix `poi-1`). |
| 3 | P0 | S | Block or warn **archiving a venue used in a live route / unredeemed pass**, and warn **editing a live route** with active passes. |
| 4 | P0 | S | Refund dialog: reason (required), amount (full/partial), what happens to queued commissions/merchant lines; red destructive button. |
| 5 | P0 | S | Remove or hide the legacy v8 items (Routte 100, Launch night, old Payouts, Redemptions) behind a collapsed "Legacy" group so nobody pays out from the wrong desk. |
| 6 | P1 | M | Restructure the sidebar into the grouped v9 layout (section 6); keep all items reachable on a 1024×768 laptop. |
| 7 | P1 | S | One page template: use `AdminShell` `title/subtitle/actions` everywhere, drop per-page padding, same width cap and error/empty/loading components. |
| 8 | P1 | M | Route builder: sticky margin/cap panel with per-channel margin, inline field errors + go-live checklist, preview/copy link, duplicate route, "N passes sold" on the list. |
| 9 | P1 | M | **Today** home screen with queues and counts (replaces the Chiang Mai Overview as default). |
| 10 | P1 | M | Orders: real table with total, paging, date/partner/route filters, CSV export, **resend wallet link** and extend expiry. |
| 11 | P1 | M | Payouts: Tawi-50 export, VAT 7% on platform fee, per-payee statement, bi-weekly vs monthly period presets. |
| 12 | P1 | S | Guestbook moderation tab in Stories (hide/show note). |
| 13 | P1 | S | Partners: search, sales/commission totals per partner, effective-date for commission changes, "N printed QR still active" note on deactivate. |
| 14 | P1 | M | **2FA + finance/content roles**, since refunds and payouts need a second pair of eyes. |
| 15 | P2 | L | Branded QR packs (PDF per hotel) and a partner portal with statements. |
| 16 | P2 | M | Replace `window.confirm/prompt` with a shared confirm dialog (amount, payee, effect, type-to-confirm for the biggest actions). |
| 17 | P2 | M | Support ↔ order linking and ownership (assignee, open/closed). |
| 18 | P2 | M | Server-side paging/filtering for the POI table; archive filter and bulk archive. |
| 19 | P2 | S | Make Analytics pass-aware (funnel by channel, breakage, redeem success). |

## 8. Top 5 changes

1. **Audit log + required refund reason (#1, #4).** Money moves without a trace today.
2. **Payouts: mark-paid, period lock, merchant names (#2, #11).** Without it the payout screen can't be paid from.
3. **Protect live routes and the venues they use (#3).** One archive or edit can break a pass someone already bought.
4. **Grouped v9 sidebar, legacy v8 items out of the way (#5, #6).** 21 flat items across three product eras is the biggest cause of operator mistakes.
5. **One page template and a Today home (#7, #9).** Consistent shell and a queue-first landing page is what makes two people able to run it.

## Appendix: screenshots

All in `docs/ux-review/img/admin/`. Screens other than the Route Pass ones ran against a dead backend, so they show loading or error states only.

| | |
|---|---|
| ![Route builder 1440](img/admin/pass-routes-1440.png) Route builder list, 1440 | ![Edit route](img/admin/job-a-edit-route.png) Edit route, margin panel at top, 1440 |
| ![Edit route 1024](img/admin/job-a-edit-route-1024.png) Edit route, 1024 | ![New route](img/admin/job-a-new-route.png) New route, defaults |
| ![Partner form](img/admin/job-b-new-partner.png) New partner | ![QR](img/admin/job-b-qr.png) Partner QR |
| ![Orders](img/admin/job-c-orders-list.png) Orders list | ![Orders 1024](img/admin/pass-orders-1024.png) Orders, 1024 |
| ![Payouts empty](img/admin/job-d-payouts-empty.png) Payouts, before run | ![Payouts run](img/admin/job-d-payouts-run.png) Payouts, after run (note `poi-1` payee) |
| ![Launch controls](img/admin/launch-controls-1440.png) Launch controls (error state) | ![Launch controls 1024](img/admin/launch-controls-1024.png) Launch controls 1024, sidebar cut off |
| ![Stories](img/admin/stories-1440.png) Stories header style | ![Analytics](img/admin/analytics-1440.png) Analytics header style |
| ![Deals](img/admin/deals-1440.png) Deals header style | ![Support](img/admin/support-1440.png) Support header style |
