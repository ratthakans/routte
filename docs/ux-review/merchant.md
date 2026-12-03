# Routte Merchant — UX/UI and flow review

Reviewer: merchant-app session · Date: 2 Dec 2026 · Base: `passport-phase1` + draft #20 (Route Pass view, mock mode)
Lens: a busy café counter, one hand, phone at arm's length, a guest waiting. Direction v9 (Route Pass) is the target model.

## How this was done (and what it can't tell you)

- Merchant web build run locally (`vite.merchant.config.ts`, `?preview=1`), rendered in headless Chrome at **390×844 @2x**, mobile emulation. Images are in `docs/ux-review/img/merchant/`.
- Screens behind sign-in were rendered with a **stand-in Supabase client with sample data** (a "Routte Review Café" with 2 perks, 3 redemptions, 2 card charges). Numbers on those screens are invented. Route Pass uses #20's built-in mock mode.
- **Not screenshotted, reviewed from code only:** the scan amount screen, "waiting for member" screen and the card-charge results (declined / timed out / unknown) — they need a real passport token and Stripe. Also **not testable here:** real camera, iOS safe areas, the on-screen keyboard over inputs, one-hand reach, haptics. Those need a pass on a real iPhone; I mark such points *(device check)*.
- Thai is the default language for staff (`setDefaultLanguage`). I captured Thai for Home, Login, Register, More and Route Pass, English for the rest; copy checks for the rest come from `th.json`.

## Verdict in one paragraph

The app is a tidy, consistent dark UI with a strong primary action (Scan) and one genuinely great counter screen (Update). But it is built around the **old Passport model**: scan a member, apply a perk, charge a saved card, see how Routte "discovered you". Under the pass model the guest shows a one-time screen and staff only watch, so the most prominent thing on Home (Scan) becomes the fallback and the thing staff need (what to serve, who is arriving, did it land) is a card below the fold. Day-1 onboarding is the weakest part: no forgot-password, no explanation of what Routte is doing for a new merchant, and a self-search "claim your venue" flow that does not fit invited Phuket merchants.

---

## Screen by screen

Severity: **P0** must fix before pilot · **P1** should · **P2** nice. Effort: **S** < ½ day · **M** 1–3 days · **L** a week+.

### 1. BusinessLanding (partner.routte.to, web only)
![](img/merchant/landing-en-fold.png) ![](img/merchant/landing-th-fold.png)
Full page: `img/merchant/landing-en.png` (≈7,500 px tall on a phone).
**Verdict:** well-made pitch, wrong product. Hero, "Join free" and the sign-in button are clear and thumb-reachable. But the page sells the Passport/commission model ("their passport is their wallet", 10% on bills guests pay through Routte, "scan → charge → paid"). It is also very long on a phone, and the live site, not the app, is where a merchant meets it.
- **1.1 (P0, M)** Rewrite for the pass model (guest shows a screen, you serve a set menu, paid bi-weekly on actual redemptions) or point `partner.routte.to` at the website's partner page. Owner: website session.
- **1.2 (P1, S)** Cut the page to ≤3 screens on mobile: promise, how a pass day works, apply. Move pricing detail into one accordion.
- **1.3 (P2, S)** "Join free" and "See the deal" are 52 px tall but side-by-side with unequal widths; stack them full-width.

### 2. Sign in / Create account
![](img/merchant/login-en.png) ![](img/merchant/login-th.png) ![](img/merchant/signup-en.png)
**Verdict:** clean, big fields (48 px), one primary button. Missing the basics a counter owner needs when their password is lost.
- **2.1 (P0, S)** **No "Forgot password"** anywhere (`MerchantLogin.tsx` has none; confirmed by search). A merchant locked out at opening time has only support chat, which is behind sign-in. Add Supabase `resetPasswordForEmail` and a reset screen.
- **2.2 (P1, S)** Inputs have no `autoComplete`/`name`, so iOS Keychain and 1Password do not offer to fill. Add `autoComplete="email"` / `current-password` / `new-password`, and a show-password toggle (staff type on a small keyboard).
- **2.3 (P1, S)** After Create account the form quietly flips back to Sign in with a green notice. Show a dedicated "Check your email" screen with a resend button and "wrong email?" link.
- **2.4 (P2, S)** Footer line "Sign in with the account linked to your venue" is 10 px grey; fine as hint, too small as instruction.
- **2.5 (P1, M)** Offer an email magic-link option; many café owners reuse passwords or forget them. Pairs with the pass model's invited merchants (see 3.1).

### 3. Register / claim a venue
![](img/merchant/register-en.png) ![](img/merchant/register-th.png)
**Verdict:** a blank screen with a search field. A signed-in account with no venue lands here from every tab. There is no help text under the field, no "I can't find my venue" until after typing, and the only exit is an unlabelled logout icon at the top right.
- **3.1 (P0, M)** For the Phuket pilot merchants are **invited by Routte**, not self-found: the admin adds the stop, sends an invite link/code, the merchant signs up and is attached to the venue. Replace search-and-claim with "Enter your invite code" (keep search as a secondary "Not invited yet?").
- **3.2 (P1, S)** Label the logout icon ("Use a different account"). Tap target is ~36 px.
- **3.3 (P1, S)** Add a "What happens next" strip (Routte checks within 1 business day → you'll get an email) so a pending claim doesn't look like a dead end.

### 4. Home
![](img/merchant/home-en.png) ![](img/merchant/home-th.png) ![](img/merchant/home-empty-en.png)
**Verdict:** the Scan button is exactly right for a counter: full-width, 64 px, orange, first thing. Below it the screen stacks seven things (venue card, scan, record-without-scan, Route Pass, Routte-did-for-you stats, live status, capacity, today list) and needs about 2.5 screen heights. Under the pass model Scan is the fallback, and **what to serve + who is arriving** is what staff need on first glance.
- **4.1 (P0, M)** Make Home = "Today's passes": the stop's set menu big, count "2 of 5 arrived", live list. Scan/Record move to a compact "Can't see the guest's screen?" row. (This is the Route Pass Today view promoted; it already exists in #20.)
- **4.2 (P0, S)** "Record without scanning" is a 12 px text link, about **18 px tall**. Settings gear is 40 px, the Today/7-days toggle is 28 px, the capacity −/+ are 40 px. Counter standard: ≥44 px, and the primary fallback ≥48 px. *(device check)*
- **4.3 (P1, S)** Stat captions are 10 px ("added you to a Routte"). Unreadable at arm's length. Min 12 px; shorten captions.
- **4.4 (P1, S)** "Routte did for you" (discovered / added / arrived / saved) is marketing for the owner, not a counter job. Move to Insights; keep one number on Home ("Routte guests today 6/20").
- **4.5 (P1, S)** Empty state works ("No redemptions yet today") but the four zeroes above it look broken. Hide the stats card until there's data, or show "Starts when your first guest arrives".
- **4.6 (P2, S)** Floating tab bar overlaps the last card while scrolling; add bottom padding equal to the bar + safe area on every screen (some screens already do).
- **4.7 (P1, S)** The Thai header says ร้านค้า under ROUTTE; use the same word as the app name on the App Store ("Routte Merchant" / "ร้านค้า Routte") so staff can match icon to app.

### 5. Scan passport (camera) and Record without scanning
![](img/merchant/scan-camera-blocked-en.png) ![](img/merchant/manual-en.png) ![](img/merchant/manual-offline-en.png)
**Verdict:** the camera screen is simple and has a way out (Close at top right and on the error). The camera-blocked message sits on top of the viewfinder frame so the text crosses the frame border; it tells staff to go to Settings but offers no button to get there. The manual sheet is a clear bottom sheet with an offline banner and a queue. Its perk picker repeats the title and the value ("Free iced Americano with any cake — Free iced Ameri…", truncated).
- **5.1 (P1, S)** Camera-blocked: move text and a **"Open Settings"** button below the frame; hide the frame.
- **5.2 (P1, S)** Manual sheet: show the perk title only; value on a second line. Default to the first perk (it already does) and make **Record perk** sticky above the keyboard. *(device check)*
- **5.3 (P2, S)** "Ask the member to show their passport QR" is 14 px grey on black at the bottom, under the thumb. Move up under the frame, 16 px white.
- **5.4 (P0, S)** Offline: the banner lives only inside the manual sheet. The scan screen and Home give no sign that scanning/charging will fail offline *(from code: verify and charge need the network; not tested)*. Add a **global offline banner** (see 9.1).
- **Charge screens (code review, not screenshotted):** amount entry echoes the bill on the button ("Charge ฿1,000") — good; waiting screen has Cancel; "outcome unknown" says *check the member's app before charging again* — good, exactly the right caution. Open issues: the double-tap hole is being fixed in PR #23; the whole card-charge flow is retired by v9 and should not get more design work.

### 6. Perks list and Create a perk (DealBuilder)
![](img/merchant/perks-en.png) ![](img/merchant/perks-empty-en.png) ![](img/merchant/dealbuilder-en.png)
**Verdict:** visually consistent and the status chips (Published / Pending) are clear. But it is reachable only through My Place → "Offer for Routte guests" (no tab), and the vocabulary is Passport: *badges, tiers, "custom value per badge", "who can redeem (leave empty = any member)"*. In the builder those two sections render as a bare label with nothing under them when there are no badges — a new merchant sees a broken form.
- **6.1 (P0, M)** Under the pass model the set menu per stop is configured by Routte admin (route builder), not by the merchant. Remove Perks/DealBuilder from the merchant app; show the stop's set menu read-only on Route Pass Today.
- **6.2 (P2, S)** If any perk surface survives: hide sections with no options; never show a label with an empty body.

### 7. My Place
![](img/merchant/place-en.png)
**Verdict:** the best idea in the app. "Tell us your story" with a live "What travellers see now" preview and an AI "Help me shape it" is warm and on-brand; the free-text box invites voice dictation (mic hint). Weak spots: **Save** is a dark outline button at the very bottom of a long form, easy to miss; the "Help me shape it" button looks disabled (muted brown) until you type; facts (hours, phone, price range, links) are plain fields with no format hints (e.g. hours).
- **7.1 (P1, S)** Make **Save** a sticky primary bar when something changed, with an unsaved-changes guard. *(device check: keyboard)*
- **7.2 (P1, S)** Keep story + hours + photo; hide price range, website and social URL for the pass pilot. Story text feeds the guest's wallet page (30-sec story per stop), so say so: "Guests read this in their pass".
- **7.3 (P2, S)** Hours: structured picker (open/close per day) instead of free text; guests and the wallet page need machine-readable hours.

### 8. Update (live notes)
![](img/merchant/update-en.png)
**Verdict:** the best counter screen. Six big one-tap tiles (all > 100 px), icon + two-word label + one-line description, "End" on the active one, honest footer about expiry. Keep as is.
- **8.1 (P2, S)** Time "Live until 02:31 AM" mixes 12-hour clock with the 24-hour times elsewhere; pick 24 h for Thai.
- **8.2 (P1, S)** Under the pass model "Sold out" must also be able to **pause the stop for today's passes** (guests with that stop in their route need a swap). Surface the effect: "Guests with a pass today will be offered another stop."
- **8.3 (P2, S)** Footer copy ("Crowd updates last 2 hours; everything else lasts 8…") is 13 px, two lines; fine, but cut "Crowd updates" jargon.

### 9. Offline banner and queue
![](img/merchant/home-offline-queue-en.png)
(The captured frame shows the post-reconnect toast "Synced 1 offline redemption", which is the good ending of the flow.)
**Verdict:** the plumbing is solid (per-account queue, sync on reconnect, a warning on sign-out with unsynced items). The visible signals are thin: a small amber "N pending sync" (11 px) on Home and a banner only inside the manual sheet.
- **9.1 (P0, S)** One persistent offline/reconnecting strip under the header on every tab (≥14 px), including when the **live channel** (Route Pass realtime) is down. Staff must never wonder "is it me or the network?".
- **9.2 (P1, S)** Tap the pending-sync chip to see what is queued and retry.

### 10. More (settings)
![](img/merchant/more-en.png) ![](img/merchant/more-th.png) ![](img/merchant/more-nopay-en.png)
**Verdict:** correct for App Review (Privacy, Terms, Delete account, Sign out are all there) and the language switch is obvious. But the page is dominated by the Stripe "Get paid with Routte" card with a **Refund** button on each charge, small red pills about 28 px tall next to a number staff may be tapping past. Under the pass model money is paid out bi-weekly by Routte; there is no card charge or Connect onboarding for the merchant to run.
- **10.1 (P0, M)** Replace the Stripe card with "Payout details" (legal name, bank or PromptPay, tax ID) and a link to the Statement. Remove Refund.
- **10.2 (P1, S)** Title "ROUTTE SETTINGS" duplicates the brand header on every screen; use "Settings".
- **10.3 (P2, S)** Delete account is correct (a low-emphasis text) but the confirmation is a native `window.confirm`; use a sheet that names what is kept (listing, history).
- **10.4 (P1, S)** Sign-out row sits above Privacy/Terms; swap so the destructive-but-common action is last and spaced from the legal links.

### 11. Route Pass — Today, History, Statement (draft #20)
![](img/merchant/pass-today-en.png) ![](img/merchant/pass-today-th.png) ![](img/merchant/pass-arrival-en.png)
![](img/merchant/pass-history-en.png) ![](img/merchant/pass-payouts-en.png)
**Verdict:** the right shape, but this is my own first cut and it has real flaws:
- **11.1 (P0, S)** Today shows the set menus of *all* routes in one stacked block ("One pour-over coffee + … / Iced pulled tea + …") with no hint which guest gets which. Group by menu: the menu as a heading with the guests under it.
- **11.2 (P0, S)** Rows with no name read "Guest". Show the **time slot and party size** (and a short order code the guest also sees) so staff can match the screen in the guest's hand to a row.
- **11.3 (P0, S)** No reconnect/refetch: the live view subscribes once. Refetch on app resume, on `online`, and every 60 s as a safety net; show "Live" / "Reconnecting…" (links to 9.1).
- **11.4 (P1, S)** Statement dates print as `12/1/2026` (ambiguous, M/D vs D/M). Use "1–14 Dec 2026" ranges and name the pay date. Show the per-stop lines on tap, and a "Download PDF/CSV" for the owner's accountant.
- **11.5 (P1, S)** Time format: `09:12 AM` for arrivals vs `09:00` for slots. One format.
- **11.6 (P1, S)** Redemption arrival: the toast + 6 s highlight is good; add a short haptic and a sound option, since staff look away from the phone. *(device check)*
- **11.7 (P2, S)** The dev banner ("Preview data… Simulate arrival") must never ship; it is shown only in mock mode.
- **11.8 (P1, M)** History: add a per-day total and a "disputed? ask support" action on a row; staff will be asked "did you serve table 3?"

---

## Cross-cutting findings

**Speed (taps per job).** Apply a perk by scan: Home → Scan → (point) → amount → Charge = 3–4 taps plus the member's approval. Record without scanning: Home → link → pick → (amount) → Record = 3–4, but the first tap target is 18 px. Live note: Update tab → tile = **2 taps** (best in app). Check today's arrivals under v9: today 2 taps (Home → Route Pass); target **0 taps** (it *is* Home).

**States.** Loading: spinners only; the Home "load error" screen with Retry is good. Empty: present on Home and Perks, missing on Register (blank). Error: toasts for save failures; no inline field errors on Place facts. Offline: see 9.

**Visual hierarchy and consistency.** Same dark theme, orange accent, mono small-caps labels as the member app and website. Consistent card radii and the floating pill tab bar. Two inconsistencies: monospace uppercase labels at 10 px (Insights, forms) are hard to read in daylight; and Thai is set in the same tracking as English (wide letterspacing on Thai section labels looks broken, e.g. the Thai "ROUTTE ทำอะไรให้ร้านคุณ" strip).

**Thai / English copy.** Thai is complete and natural for UI strings I read (`th.json`). Weak points: jargon carried over from the member app — *Passport, badge, tier, Routte (as a noun: "added you to a Routte")* — has no Thai gloss that a café owner would use; "perk" is translated "สิทธิพิเศษ" while the pass model calls the same thing a set menu ("เซ็ตเมนู"). Decide the pass vocabulary once (Route Pass, stop, set menu, redeem) and use it in all four products.

**Safe areas, tap targets, keyboard.** Header and tab bar use `env(safe-area-inset-*)`, good. Target-size failures: Record-without-scanning (~18), settings gear (40), capacity ± (40), period toggle (28), Refund (~28), logout icon on Register (~36), "End" chip on a live note (~32). Keyboard: the amount screen auto-focuses a number field and the Charge button is at the bottom; whether the keyboard covers it must be checked on a device. *(device check)*

**Day-1 for a new Phuket merchant.** Today's path: find the web page → sign up → confirm email → search and claim the venue → wait for approval → land on a Home that talks about "Routte guests", "discovered you", "member passport". Nothing says: *what is a Route Pass, what will guests bring, what do I serve, when am I paid.* Needs: an invite, a 3-card first-run ("Guests show a screen · Serve the set menu · Paid every 2 weeks"), a test pass (a demo guest redemption so staff can rehearse), and the stop's set menu visible before the first guest.

---

## Recommendations list

| # | Rec | Pri | Effort |
|---|---|---|---|
| 4.1 | Home = Today's passes (set menu big, arrivals live); Scan becomes fallback row | P0 | M |
| 11.1 | Group Today by menu, guests under it | P0 | S |
| 11.2 | Rows carry time slot, party size, order code | P0 | S |
| 11.3 | Refetch on resume/online/60 s; Live / Reconnecting indicator | P0 | S |
| 9.1 | Persistent offline strip on every tab | P0 | S |
| 2.1 | Forgot password | P0 | S |
| 3.1 | Invite-code onboarding instead of venue search | P0 | M |
| 6.1 | Remove Perks / DealBuilder (set menu comes from admin) | P0 | M |
| 10.1 | Replace Stripe card/Refund with Payout details + Statement | P0 | M |
| 1.1 | Rewrite or retire the landing for the pass model | P0 | M |
| 4.2 | Tap targets ≥ 44 px (record link, gear, ±, toggle, Refund, logout) | P0 | S |
| 2.2 / 2.3 / 2.5 | Autofill attrs + show-password; check-email screen; magic link | P1 | S/S/M |
| 3.2 / 3.3 | Label logout; "what happens next" | P1 | S |
| 4.3 / 4.4 / 4.5 | Min 12 px captions; move "Routte did for you" to Insights; hide zero stats | P1 | S |
| 5.1 / 5.2 | Camera-blocked layout + Open Settings; manual sheet picker | P1 | S |
| 7.1 / 7.2 | Sticky Save; trim My Place to story + hours + photo | P1 | S |
| 8.2 | Sold out pauses the stop for today's passes | P1 | S–M |
| 9.2 | Pending-sync detail | P1 | S |
| 11.4 / 11.5 / 11.6 / 11.8 | Statement date ranges + export; one time format; haptic on arrival; History per-day totals + dispute | P1 | S–M |
| 10.2 / 10.4 | "Settings" title; reorder sign-out / legal | P1 | S |
| first-run | 3-card first-run + rehearsal pass | P1 | M |
| 1.2 / 1.3 | Shorten landing; stack buttons | P2 | S |
| 5.3 / 8.1 / 8.3 / 10.3 / 7.3 / 11.7 | Copy and polish items | P2 | S |
| vocab | One pass vocabulary (Thai + English) across products | P1 | S |

## Top 5 changes

1. **Make Route Pass the Home screen** — set menu in large type, "2 of 5 arrived", live list; Scan demoted. (4.1 + 11.1–11.3, P0, M)
2. **Fix account basics and Day 1** — forgot password, autofill, check-email screen, invite-code onboarding, 3-card first run with a rehearsal pass. (2.1, 2.2, 2.3, 3.1, P0/P1, M)
3. **Make connection state impossible to miss** — a persistent offline / reconnecting strip, refetch on resume, "Live" indicator on Route Pass. (9.1, 11.3, P0, S)
4. **Counter-grade targets and type** — every tap target ≥ 44 px (≥ 48 for the fallback), nothing under 12 px that staff must read. (4.2, 4.3, P0, S)
5. **Cut the Passport-model surface and replace money screens** — Perks/DealBuilder, card charge, Refund, Connect onboarding go; payout details + bi-weekly Statement come. (6.1, 10.1, P0, M)

## Which current screens to cut for the pass model

| Screen | Decision | Why |
|---|---|---|
| BusinessLanding (in the app) | **Cut** from the app; website owns the partner page | Web acquisition; sells the old model |
| Sign in / Create account | **Keep, fix** | Needed; add forgot password |
| Register / claim (search) | **Replace** with invite code | Phuket merchants are invited |
| Home (stats, capacity, today list) | **Rebuild** around Route Pass Today | Scan is no longer the main job |
| Scan passport + Record without scanning | **Demote** to a fallback row | Guest's one-time screen is the proof |
| Card charge flow (amount, waiting, results) | **Cut** | Stripe POS charge; v9 retires it (PR #23 only closes a live-money bug) |
| Perks list + DealBuilder + badges | **Cut** | Set menu is set by admin |
| My Place | **Keep, trim** | Story + hours + photo feed the guest's wallet |
| Update (live notes) | **Keep** | Best screen; add "pause stop today" |
| Insights | **Rewrite** | Funnel "discovered you" doesn't exist; show passes, redemptions, breakage |
| More: Stripe payouts + Refund | **Replace** with Payout details + Statement | Platform pays bi-weekly |
| More: support, language, privacy, terms, delete, sign out | **Keep** | Store requirements |
| Route Pass Today / History / Statement | **Keep, fix per section 11** | The new core |
