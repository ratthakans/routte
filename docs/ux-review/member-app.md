# Member app — UX/UI and flow review

Reviewer: routte-app session · Date: 2 Dec 2026 · Build reviewed: `origin/passport-phase1` (iOS 1.0.1 build 47 code) · Viewport: 390×844 @2x

Purpose: the member app is paused. This review decides what carries into the **web Route Pass** (Q1 2027) and the **Phase 2 App Clip** (Q2 2027) described in `direction-v9.md`. Nothing here changes app code.

## How this was done (and what it can't tell you)

- Ran the member app locally (`npm run dev`, `?preview`) in a headless Chromium at 390×844, touch + mobile UA, Chiang Mai geolocation.
- **No real backend and no real account.** Supabase calls were intercepted and answered with canned data, and the app was given a fake signed-in session. So every screen below is the real UI, but its *data* is mock: the route is five invented "Sample …" stops, and the repeated photo is a placeholder, not a design choice.
- **Safe areas are not testable in a desktop browser** (`env(safe-area-inset-*)` is 0). Top/bottom inset problems are judged from code, and called out as such. The floating-nav and offline-banner findings below are real in the screenshots; the notch/home-indicator behaviour is not.
- **Not captured as screenshots, reviewed from code only:** the update wall (native-only), the redemption-win sheet (needs a live merchant charge), the first-run coach-mark tour (did not render in the harness), the delete-account confirm (a native `window.confirm`), Walk Mode's live state (its function call was mocked to fail, so only the error state is shown), the passport QR itself (code generation failed on the mock, so only the sheet and its error state are shown).
- Thai was checked on Home and Route only.

Image paths are relative: `img/member/NN-name.png`.

---

## Verdict at a glance

W = web Route Pass (Q1 2027) · C = App Clip (Q2 2027)

| # | Screen | Verdict | One line |
|---|---|---|---|
| 1 | Auth | **Adapt** (W: drop, C: drop) | Strong first frame, but the pass has no account; a magic link replaces all of it. Keep the "see a sample" link. |
| 2 | Onboarding (location) | **Adapt** | The best single-ask screen in the app. Keep the pattern; the Chiang Mai default must become the pass's neighbourhood. |
| 3 | Home — three questions | **Adapt** | Time / feeling / company chips are the right idea. In the pass they become the Vibe choice. CTA collides with the nav. |
| 4 | Generating | **Keep** | Narrated waiting with chapters is the best loading screen here. Raw server errors leak through it. |
| 5 | Route view | **Adapt** | Clear hierarchy and the "why" line are keepers. Removable/draggable stops are an AI-route feature the pass doesn't want. |
| 6 | Route map | **Keep** (adapt) | Numbered stops on a map plus a stat strip works. Needs a label, and English map labels. |
| 7 | Active trip | **Keep** | The pass wallet should look like this: one stop, one live distance, one primary action. |
| 8 | End trip + recap | **Adapt** | Right moments, wrong order. Upsell and survey sit on top of the celebration. |
| 9 | Passport + QR + redemption win | **Adapt** | The proof screen is the product. The bilingual staff card is a must-keep. Drop tiers/badges. |
| 10 | Perks map | **Drop** (W), maybe C | Empty state is illegible. A 4-stop pass doesn't need a venue map of perks. |
| 11 | Explore | **Drop** | Hides its own content; a catalogue is the opposite of a curated pass. |
| 12 | Walk Mode | **Drop** | Free-roaming "an hour around you" contradicts a fixed 4-stop route. |
| 13 | Upgrade | **Drop** | Three offers stacked; the pass is one price. Reuse only the Trip-Pass framing. |
| 14 | Profile (+ delete account) | **Adapt** | Needed for the app; the web pass has no account. Delete-account flow is below standard. |
| 15 | Preferences | **Drop** | Duplicates Profile and Home. |
| 16 | Closed-launch wall | **Keep** (pattern) | Honest and calm. The same pattern fits "this pass isn't live in your area yet". |
| 17 | Update wall | **Adapt** | Fine for an app; hard-coded English. Not needed on web. |
| 18 | Offline | **Adapt** | A banner exists; it covers the page header. The pass wallet *must* work offline. |
| 19 | 404 | **Drop / rebuild** | Off-brand, English only, "Oops!". |

---

## Screen by screen

Each entry: **(1)** first glance · **(2)** flow friction · **(3)** hierarchy/consistency · **(4)** TH/EN copy · **(5)** safe areas, targets, keyboard · **(6)** carry-over.

### 1. Auth — `img/member/01-auth-signin.png`, `02-auth-signup.png`
1. Instantly clear: tagline "Don't search the city. Experience it.", one orange button, then Google and Apple.
2. The primary button says **"Sign in / Sign up"** and opens an email form whose submit says "Sign in" with "Don't have an account? Sign up" below. Two decisions hide behind one label. The form view is reached by a button, so the email path costs an extra tap before any field appears. "Curious? See a sample Routte →" is a quiet, good escape for the undecided, but it is the smallest thing on the page.
3. Good: a single saturated CTA, secondary providers in outline, legal line at the foot. The hero photo is dim enough for white text. The "LOCAL EXPERIENCE NETWORK" mono eyebrow is faint (low contrast on the photo).
4. English is crisp. The email-form view repeats the long headline, which pushes the inputs to the lower third of the screen.
5. Targets are 56pt tall, good. On the email view the keyboard will cover the lower half; the form sits low so it relies on scroll-into-view (not testable here).
6. **Web: drop** (no account; magic-link from the purchase email). **C: drop** (Apple Pay + email receipt). **Keep** the "see a sample" link as a prominent "See an example pass" on the sales page.

### 2. Onboarding (one ask: location) — `23-onboarding.png`
1. One question, one picture (a quiet radar), one primary button. Nothing else competes.
2. Two exits, both honest: "Use my location" and "Not now — start in Chiang Mai". A privacy sentence sits under them. Permission is asked in context, with the reason first. The "Not now" default silently assumes a city.
3. Very good hierarchy; the radar mark is reused by Walk Mode, which makes it feel like a system.
4. "Used only while you plan and walk. Never sold, never shown to venues." is a strong, specific promise. Keep the specificity.
5. The brand line sits at y≈0 in this capture because the desktop browser has no top inset; the page uses `safe-area-top`, so assess on device. Targets are fine.
6. **Keep the pattern for the web pass:** ask only what you can't proceed without, give a real reason, give a real skip. For the pass the only ask is the visit date (and maybe language), not location.

### 3. Home — the three questions — `04-home.png`, `05-home-scrolled.png`, `25-home-th.png`, `21-offline.png`
1. Strong: a big question ("How do you want to spend your time?"), then four short chip rows: time, feeling, company, getting around. Chips are tappable, selected = orange.
2. Everything is optional and has a sensible default (Half a day, Walk selected), so "Make my Routte" works in one tap. Friction: (a) in the first viewport the **primary button is partly hidden behind the floating nav pill**; the thing the whole screen exists for is the thing that is occluded. (b) The free-text path ("Or tell Routte in your own words…") is below the fold and is a second, different way to do the same job. (c) A "Resume" banner at the top is useful but pushes the question down. (d) Walk Mode is promoted in a card between the CTA and the free-text box, which splits the primary action from its sibling.
3. Feeling chips are a second tier of hierarchy than time/company (they wrap to two rows, the others to one), which looks accidental rather than intentional. The mono eyebrows ("I HAVE", "I'M FEELING") are a nice, consistent device.
4. Copy reads as a sentence ("I have / half a day / I'm feeling / slow / I'm with / date"). That is the app's best copy idea. In Thai (`25-home-th.png`) the eyebrows lose their mono-caps treatment and drop to ~12px, so the sentence structure stops reading as a form and the section labels are weaker than in English. The bottom nav stays English for "Routte"/"Passport" and Thai for "สำรวจ" — a mix that looks unfinished.
5. Chip height ≈ 40pt (below the 44pt guideline); the whole row is dense but spaced adequately. Nav pill needs reserved space under it.
6. **Adapt.** The "I have / I'm feeling / I'm with" grammar is the right way to pick a **Vibe** on the web sales page. Do not ship it as five rows; keep it to the one that decides the route.

### 4. Generating — `31-generating-loading.png`, `06-generating.png` (error)
1. A narrated wait: "ROUTTE IS WRITING — your day, chapter by chapter", a checklist of chapters ("The opening", "A slow moment", …) filling in, a progress bar, and a small Cancel.
2. No friction; it turns a 10–30 second wait into progress you can read. Cancel is a text link, small but present.
3. Calm, centred, on-brand; the serif italic subtitle is the strongest typographic moment in the app.
4. **Failure (`06-generating.png`)**: the screen printed the raw string *"Edge Function returned a non-2xx status code"* (code: `Generating.tsx` shows `e.message` when there is no mapped code). A traveller should never see that. The buttons ("Try again", "Back to Home") are right.
5. Targets fine.
6. **Keep the waiting pattern** for pass checkout/redeem-code creation ("Preparing your pass…", then steps). **Fix the error mapping** before it is copied.

### 5. Route view — `07-route.png`, `08-route-scrolled.png`, `26-route-th.png`
1. Cover card with date, title, stats (5 stops · 3.4 km · 3h 45m), an opening line, then "THE PATH". Clear.
2. One persistent primary ("START THIS ROUTTE") — good. The **map is behind an unlabelled icon** in the header, next to a QR icon and a "⋯" menu; three icons with no text. Each stop card carries a ✕ (remove) in the top-right next to the title and a drag handle on the left; both are 36pt targets. Add-a-stop sits at the bottom, below the fold.
3. Hierarchy is good: time + type chip + name + duration, and the orange-barred "WHY ROUTTE PICKED THIS" line beneath each stop is the most trust-building element in the app. Type chips (VENUE / LANDMARK) use two colours with no legend.
4. In Thai (`26-route-th.png`) the title and the "why" line stay English because they are generated content; UI labels translate. The date shows a Buddhist-era year (2569), correct for Thai.
5. The "ROUTTE" shield badge sits over every stop photo; with real photos it will cover part of each image. The ✕ and drag handle are both below 44pt and sit within a thumb-width of the title.
6. **Adapt.** Keep: cover, stat strip, numbered path, per-stop "why" line, one persistent CTA. Drop: remove, reorder, add-a-stop (the pass is four fixed stops). Label the map.

### 6. Route map — `09-route-map.png`
1. A map with numbered orange stops joined by a dashed line, then a four-up stat strip and the path list. Immediately readable.
2. Back and share only; list below the map keeps leg distances ("↓ 0.7 km") — good. No tap-to-open-in-Maps visible at this scroll position.
3. Consistent with the route view (same cards, same type chips).
4. The map tiles are OpenStreetMap with **Thai-only street names** even in English, and an OSM "2025" shield; for a visitor who can't read Thai the map is decoration. The stat strip repeats "morning" as a "DAYPART" value, which reads as a label, not a number.
5. Fine.
6. **Keep.** Use localised map labels (or a tile style with Latin names) for visitors.

### 7. Active trip — `10-active-trip.png`, `27-active-trip-settled.png`
1. One stop at a time: "Stop 2 of 5", time, photo, name, why-line, category, then **Live distance 309 m · ~4 min by Walk**, an "Open in Maps" button, and a bottom bar with Skip and **DONE, NEXT!**. A progress bar and pagination dots sit above.
2. The best flow in the app: one primary action at the thumb, "Open in Maps" for turn-by-turn instead of rebuilding navigation, a two-tap End-trip confirm ("TAP TO CONFIRM", `ActiveTrip.tsx:238`), and persisted state with a "Picking up where you left off — stop 2" message (so an iOS kill doesn't lose the day). The header is crowded: Live, **PERK**, **END TRIP** in one row; "PERK" alone doesn't say it opens the QR.
3. Strong focus: the bottom nav is gone, so the screen is one task. Two progress indicators (bar + dots + "Stop 2 of 5") say the same thing three times. Walk Mode is advertised again mid-screen.
4. "Done, next!" is lively; "Skip" is plain. Good tone.
5. The bottom bar sits flush with the bottom edge in this capture (no inset in a desktop browser); on device it should add the home-indicator inset (not verified here). Button heights were not measured.
6. **Keep — this is the model for the web pass wallet:** one stop, live distance, Open-in-Maps, a single primary "I'm here / redeem", persisted progress. Rename "PERK" to the thing it is.

### 8. End trip and recap — `11-end-trip.png`, `28-end-trip-recap.png`
1. `28`: "Routte complete!", the route name, three stats (stops, planned distance, time), a "Moment of the day" quote, a Pro pitch, **SHARE TRIP CARD**, Back to home. Warm and clear.
2. On arrival, `11` shows a **feedback sheet opens over the confetti** ("How was your Routte? 30 seconds…": Not quite/Good/Great, 8 vibe chips, pace, free text, Send, Skip). The celebration is hidden behind a survey the moment it starts, and the confetti is drawn over the sheet's text. Four inputs for "30 seconds" is optimistic. In the recap, a **"DAYS LIKE THIS, UNLIMITED — Routte Pro ฿249/month"** card sits between the emotional moment and the share button.
3. Share is the strongest orange; Back to home is quiet. Sequence is the problem: survey → pitch → share.
4. "Planned in 30 seconds. Lived in —." showed a dash because this harness opened `/end-trip` directly (duration comes through navigation state), so that dash is a test artefact, not a bug — but a direct visit shows "—" in a headline stat, so it needs a fallback line.
5. Fine.
6. **Adapt.** Keep "Moment of the day", the share card and "Lived in 4h 12m". Reorder: celebrate → share → (later) a one-tap rating. No upsell here. The v9 "Route Recap Card" (4 stamps) belongs in this slot.

### 9. Passport, QR, redemption win — `12-passport.png`, `29-passport-qr.png`
1. Passport: a name card ("Add your name ✎"), a tier chip ("Routte"), a big orange **Show my passport**, a savings counter (**฿0 — Redeem your first perk to start saving**), then "Your badges".
2. One tap from the card to the QR sheet. The QR sheet is a white tile in an orange ring with a bilingual **"สำหรับพนักงาน · FOR STAFF — scan this in the Routte Merchant app"** card beneath it. In this capture code generation failed (mock) and shows "Couldn't create your code. Tap retry." — the Retry button looks disabled (pale orange on white).
3. The savings counter is a good motivator. But **"YOUR BADGES" contains one card that is an ad** ("FOUNDING MEMBER — Unlock the full perk network, See plans"), and the tier orb (a glossy green sphere) reads as an emoji. "Add your name" in grey is the largest text on the screen and looks like a disabled field.
4. The bilingual staff card is the best copy in the app: it tells the person at the till what to do, in their language.
5. Share and settings icons are 36pt; the QR close button is ≈ 36pt.
6. **Adapt.** Keep: the big one-tap proof, the bilingual "for staff" explanation, the "saved ฿X" counter. Drop: tier orb, badges, in-badge upsell. The pass's *Dynamic Redeem Screen* should inherit the bilingual staff card and the white tile. (Redemption-win sheet: from code, `RedemptionWinSheet.tsx` shows "saved ฿amount" or the perk applied, with a share action; keep as the post-redeem moment.)

### 10. Perks map — `13-perks-map.png`
1. A full-screen map, a "0 perks near you" pill, a Perk button. At a glance it is a map of nothing.
2. Dead end: the empty state sits **directly on the map tiles with no surface** and the map's street names run through the text ("No mappable perks yet — new partners are added weekly. Check the perks list on your Passport."). It sends you to a list on a different screen.
3. Unreadable: grey text over a busy map.
4. English only; the sentence is fine once legible.
5. A location button sits in the middle of the screen over the same text.
6. **Drop.** The pass shows its four stops; there is no perk-discovery map. If an empty map ever ships, the message needs a card.

### 11. Explore — `14-explore.png`, `32-explore-expanded.png`
1. First view is a search field and one button, "See all 13 places", with ~1000px of blank space under it. The list is collapsed by default (`showAll` starts false) unless you search.
2. A screen whose content is hidden behind a tap. Expanded (`32`) it is a clean two-column card grid with heart and "+" actions, but **two different temples and two different markets share one photo each** — a placeholder reuse that makes the catalogue look fake.
3. The grid is good; the collapsed state is the problem.
4. "13 items" in mono next to the city chip is inconsistent with the "See all 13 places" copy below it.
5. Heart and + buttons ≈ 36pt.
6. **Drop** for the pass. If a "more nearby" ever appears, show the first row open.

### 12. Walk Mode — `15-walk-mode.png`
1. Error state only (mock): "Couldn't put the hour together. Check your connection and try again." + Try again. Plain and kind.
2. A feature that builds a one-hour route around wherever you stand. It is promoted on Home, Active trip and Upgrade ("FREE UNTIL 31 JAN").
3. Title "A walk around you" with an orange "WALK MODE" mono eyebrow and a "FREE UNTIL 31 JAN" pill — three labels before the content.
4. n/a.
5. n/a.
6. **Drop** for the pass: it competes with the fixed route and with the "no guided walking tours" constraint in `direction-v9.md` (an automated route is probably not a "guided tour", but that is a legal call for the PM).

### 13. Upgrade — `16-upgrade.png`, `34-upgrade-scrolled.png`
1. "Choose your pace" with a Trip Pass (฿199, 14 days, no subscription) card, a Monthly/Annual toggle, and Free vs Pro cards.
2. Three decisions on one screen (one-off pass, billing period, tier). The "Get a Trip Pass" button sits above the plan comparison, so the cheapest option is the loudest. Pro's "Walk Mode — free for everyone until 31 Jan, then part of Pro" mixes a promo date into a feature list.
3. Good: Free is marked "YOUR PLAN" and Pro is visually warmer. The floating nav sits over the first Pro CTA when you land.
4. "Everything in Free — Routte doesn't grade quality by plan" is a rare, good line. Keep that sentiment on the pass page.
5. Fine.
6. **Drop** the screen. **Keep** the Trip-Pass framing ("N days of everything. No subscription.") for the sales page. The v9 price (฿1,290) is shown on the pass sales page, once, with the store value (฿1,550).

### 14. Profile (and delete account) — `17-profile.png`, `18-profile-scrolled.png`
1. Avatar, name/email, three counters (days gone on / Routtes kept / places kept), "Your vibe & interests", Saved (trips/places tabs), membership, payment card, settings.
2. Passport and Profile are two places for "me"; Profile is reached from Passport's gear icon but the nav highlights Passport. "Pro" is advertised here again. **Delete account** is a tiny grey text link at the very bottom; tapping it opens a native browser `window.confirm("Delete your account and all your data permanently? This cannot be undone.")`, no explanation of what is deleted (saved routes, passport, payment card), and no mention of whether a subscription or card on file is cancelled (not verified in code — the RPC is `delete_account`).
3. Sign-out is a red outlined button, delete is nearly invisible, both are sound. Cards are consistent.
4. "Language · ภาษา" with an EN/ไทย toggle is a good bilingual affordance.
5. Last rows (settings) scroll under the floating nav, as on every tab.
6. **Adapt.** The web pass has no profile. For the app/App Clip: replace `window.confirm` with an in-app sheet that lists what goes, and keep the language toggle shape.

### 15. Preferences — `19-preferences.png`
Empty "None yet" interests (the harness's seeded interests used different ids, so don't read much into that), transport tiles, a voice-cue toggle. Duplicates Home's "getting around" and Profile's vibe row. **Drop.** Transport tiles are the right size (≈ 80pt) — use as the standard chip size elsewhere.

### 16. Closed-launch wall — `20-closed-wall.png`
Hourglass icon, "Routte isn't open yet", "We're getting Chiang Mai ready. Your account is saved — you'll get in automatically the day Routte opens.", Sign out. Clear, honest, no dead-end tone, and the server supplies the title/message. One gap: there is no way to leave an email or tell a friend, so waiting users have no action but sign out. **Keep** the pattern for "this city isn't live yet".

### 17. Update wall — (code: `UpdateRequiredWall.tsx`)
A blocking screen with an icon, title (translated), a message and a "Get the update" App Store link, plus "build 47 · requires 50" in mono. The **fallback message and the button label are hard-coded English**, so a Thai user on a retired build gets English. Not needed on web (served fresh). **Adapt** for the App Clip only if it has versions.

### 18. Offline — `21-offline.png`
A red pill "Offline — some features are unavailable" fixed to the top. It is on-brand, but it **overlays the page header** (the city chip is hidden under it) instead of pushing content, and "Make my Routte" is still presented as enabled. For a pass used on a street with poor reception, the wallet must render and the redeem screen must work from cache; that is a product requirement, not a banner.

### 19. 404 — `22-not-found.png`
"404 / Oops! Page not found / Return to Home" on a different dark grey than the rest of the app (`#1a1d24`-ish vs the app's near-black), in English only, with default template copy. **Rebuild** on-brand and bilingual.

### First-run coach marks — (code: `OnboardingTour.tsx`; did not render in the harness)
A skippable "step n of N" coach-mark tour over Home, shown once (`routte_tour_v2_done`). Not seen, so not rated. Recommendation: do not carry a tour to the web pass; a one-sentence "how it works" on the sales page does the job.

---

## Cross-cutting findings

- **System screens are untreated.** Raw errors (Generating), a native `confirm()` (delete account), a template 404, an English-only update wall. The polished screens are the exception, the system screens are the rule.
- **Upsell placement.** The ฿249 Pro price appears on Passport (as a "badge"), Profile, the end-trip recap, and Upgrade — four places, with the end-trip one between the celebration and the share button.
- **Floating bottom nav** overlaps the primary CTA on Home (first viewport), the Pro CTA on Upgrade, and the last rows of Profile. Nothing reserves space for it.
- **Tap targets.** `w-9 h-9` (36pt) is used on 30 controls across `src/pages` and `src/components` (back, map, more, ✕, close, share, hearts). Chips are ≈ 40pt. Platform guideline is 44pt. Counted with grep, not measured on device.
- **Type size.** 241 occurrences of `text-[9px]`/`text-[10px]` in `src/pages` and `src/components` (mostly mono eyebrows). Fine as decoration, poor as the only carrier of meaning; Thai text is the first thing to break at that size.
- **Thai.** Translations cover UI chrome well. Gaps: generated content (route names, "why" lines) stays English; nav labels mix scripts; Thai loses the mono-caps eyebrow style and reads smaller; hard-coded English in the update wall and the 404.
- **Motion.** Used well in Generating and Passport; confetti competes with the survey on End trip.
- **Dark-only.** The app is dark-themed throughout. The pass will be opened in bright sun; test contrast outdoors and consider a light theme for the wallet.

---

## Recommendations

Priority: **P0** fix before any reuse · **P1** do in the web pass build · **P2** polish. Effort: **S** ≤ 1 day · **M** 2–5 days · **L** > 1 week.

| # | Pri | Effort | Recommendation |
|---|---|---|---|
| R1 | P0 | S | Never show raw server/exception text. Map error codes to written Thai/English copy with a retry, in every flow (Generating shows `e.message`; the pass checkout and redeem will inherit this). |
| R2 | P0 | S | Reserve space for the floating nav (or hide it) so the primary CTA is never occluded. For the pass: one sticky bottom CTA per screen, no competing floating bar. |
| R3 | P0 | M | Redeem screen: carry over the bilingual "For staff" card and the white code tile, and make the failure state obvious (a real, enabled-looking Retry). Cache the code state so a bad connection doesn't blank it. |
| R4 | P0 | M | Offline-first wallet: the pass page and the redeem screen must render with no network after first load (the app only shows a red banner). |
| R5 | P1 | S | Take upsells out of proof/celebration moments and out of "badges". One price, one place. |
| R6 | P1 | M | Re-sequence End trip: celebrate → share → optional one-tap rating later. No survey over confetti; 4 inputs is not "30 seconds". |
| R7 | P1 | S | Replace `window.confirm` for destructive actions with an in-app sheet that states exactly what is deleted and what is not (check whether subscriptions/card on file are cancelled). |
| R8 | P1 | S | Raise tap targets to ≥ 44pt: route-card ✕ and drag handle, back/map/more icons, hearts, chips. |
| R9 | P1 | M | Thai type scale: minimum 14px body, a Thai-specific eyebrow style (no letter-spaced caps), consistent nav labels; translate every hard-coded string (update wall, 404). |
| R10 | P1 | S | Rename "PERK" in the active-trip header to the real action (e.g. "Show pass") and put "End trip" in a secondary place. |
| R11 | P1 | S | Show real, per-place photos or a deliberate illustration style. Never reuse one stock image for different venues (Explore) or one placeholder for every stop (Route). |
| R12 | P1 | M | Make the Vibe the single choice on the sales page, reusing the Home chip grammar ("I have / I'm feeling / I'm with"). Don't port four rows. |
| R13 | P2 | S | Label the map entry on the route view ("Map") rather than a lone icon beside QR and "⋯". |
| R14 | P2 | S | Map tiles with Latin street names for English users (or a bilingual tile style). |
| R15 | P2 | S | Offline banner should push content down (or be dismissible) and disable actions that need the network. |
| R16 | P2 | S | Rebuild the 404 on-brand, bilingual, with a primary "Back" action. |
| R17 | P2 | S | Perks-style empty states sit on a card, never directly over a map or photo. |
| R18 | P2 | M | Evaluate a light theme for the wallet and redeem screens (outdoor sun). |
| R19 | P2 | S | Fallback for stats that can be empty ("Lived in —"): hide or replace the sentence when the value is unknown. |
| R20 | P2 | S | Closed/limited-availability wall: add a "tell me when it opens" email field so waiting users have an action. |

---

## The 5 best patterns to reuse in the pass

1. **Narrated waiting** — chapters ticking over with a real progress bar and a Cancel (`31-generating-loading.png`). Reuse for "preparing your pass" and the 90-second redeem code.
2. **"Why Routte picked this"** — one orange-barred sentence under every stop (`07-route.png`). It is the cheapest trust device in the app; give every pass stop one.
3. **One-stop focus screen** — no nav, a live distance, Open-in-Maps, one primary action at the thumb, and resumable state (`27-active-trip-settled.png`). This is the pass wallet.
4. **Bilingual "for staff" card on the proof screen** (`29-passport-qr.png`) — tells the person at the till what to do, in Thai and English. Essential when the merchant needs no app.
5. **One-ask onboarding with an honest skip** (`23-onboarding.png`) — one question, the reason in one sentence, a real "not now", a specific privacy promise.

## The 5 worst to avoid

1. **Raw error strings to users** — "Edge Function returned a non-2xx status code" on a full-screen error (`06-generating.png`).
2. **Upsells in the wrong place** — a Pro card between "Routte complete!" and Share, and an ad filed under "Your badges" (`28-end-trip-recap.png`, `12-passport.png`).
3. **A floating nav that sits on top of the primary action** — Home's "Make my Routte", Upgrade's Pro button, Profile's last rows (`04-home.png`).
4. **Content hidden behind a tap or an unlabelled icon** — Explore's collapsed list with an empty screen, the route map behind a lone icon, the free-text path below the fold (`14-explore.png`, `07-route.png`, `05-home-scrolled.png`).
5. **Untreated system moments** — a native `confirm()` for deleting an account, a template 404, an English-only update wall, an empty-state sentence printed over a map (`22-not-found.png`, `13-perks-map.png`).

---

## Screenshot index

| File | Screen |
|---|---|
| `01-auth-signin.png`, `02-auth-signup.png` | Auth, email form |
| `23-onboarding.png` | Location ask |
| `04-home.png`, `05-home-scrolled.png`, `25-home-th.png` | Home, scrolled, Thai |
| `24-home-tour.png` | Home (the coach-mark tour did not render) |
| `31-generating-loading.png`, `06-generating.png` | Generating, loading and error |
| `07-route.png`, `08-route-scrolled.png`, `26-route-th.png` | Route view, scrolled, Thai |
| `09-route-map.png` | Route map |
| `10-active-trip.png`, `27-active-trip-settled.png` | Active trip |
| `11-end-trip.png`, `28-end-trip-recap.png` | End trip with and without the feedback sheet |
| `12-passport.png`, `29-passport-qr.png` | Passport, QR sheet |
| `13-perks-map.png` | Perks map |
| `14-explore.png`, `32-explore-expanded.png` | Explore collapsed and expanded |
| `15-walk-mode.png` | Walk Mode (error state) |
| `16-upgrade.png`, `34-upgrade-scrolled.png` | Upgrade |
| `17-profile.png`, `18-profile-scrolled.png` | Profile |
| `19-preferences.png` | Preferences |
| `20-closed-wall.png` | Closed-launch wall |
| `21-offline.png` | Offline |
| `22-not-found.png` | 404 |

Images were captured at 2× and downsized to 520px wide to keep the repo small.
