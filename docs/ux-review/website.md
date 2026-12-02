# routte.to — UX/UI and flow review

Review only. No app code changed. Reviewer: routte-website session, 2 Dec 2026.

## What was reviewed and how

- **Public site** = PR #27 (`claude/website-cancel-launch`, the site after Phase 0). **Pass flow** = draft PR #22 (`claude/route-pass-web`, `/pass/*`) in `?mock=1` mode. Both were merged in a throwaway local branch (never pushed) and run with `npm run dev`.
- Walked at **390×844** (iPhone) and **1440×900**, Thai and English where the page has both. Screenshots are real Chromium captures (Playwright) in `img/website/`: `{screen}-{m|d}-{th|en}.png` (`m` = 390 wide, `d` = 1440 wide; long pages are full-page).
- **Limits you should know about**
  - The backend was not reachable (dummy Supabase URL). Data-driven states that need real rows were not seen: the First 300 counter (it hides itself), real `/r/:id` routes, real Stripe checkout, real redemption. The pass flow used the mock; error states (checkout failure, offline redeem, bad token) were produced by intercepting the real calls.
  - Safe-area insets are not emulated by the browser. Safe-area comments come from reading the code and are marked *(code)*.
  - "Hotel guest scanning a QR" and "Phuket traveller" verdicts are judgement, not user testing.
- Scale used below: **P0** = blocks conversion or is wrong/risky now; **P1** = clear friction, fix before launch; **P2** = polish. Effort **S** (< ½ day), **M** (1–3 days), **L** (a week or more).

## Findings that need action before anything else

1. **P0 · S — `/launch?t=<code>` crashes the page.** Screenshot: `img/website/launch-ticket-notfound-m-en.png` ("Something went wrong"). Cause is in my PR #27: `const rpc = supabase.rpc as ...; rpc('launch_ticket', ...)` detaches the method from its client (`Cannot read properties of undefined (reading 'rest')`). Every ticket-holder link and QR would hit this. Fix: call `supabase.rpc('launch_ticket', …)` directly (or `.bind`). Not fixed here because this task is review-only; it is a one-line change on #27.
2. **P0 · S — A personal Gmail address is the public contact** on Privacy, Terms, Support and Data Terms (`LegalDoc.tsx:15`, `Support.tsx:38`, `DataTerms.tsx:64`), while the pass wallet footer says `support@routte.to` (my invention in #22; confirm that mailbox exists). Use one role address everywhere.
3. **P0 · S — The landing page has no way forward** (details below), and **forces Thai first** for visitors with no saved language (`Landing.tsx` `setDefaultLanguage('th')`). Most Phuket visitors are not Thai readers.

---

## 1. Landing `/`

| | |
|---|---|
| Mobile | `landing-m-th.png`, `landing-m-en.png` (≈8,000 px tall) |
| Desktop | `landing-d-th.png`, `landing-d-en.png` |

**Verdict.** Well-written, handsome, and now purposeless: nothing on it can be clicked that leads to a purchase, sign-up or even an email capture. In five seconds a Phuket traveller learns "something is coming to Phuket Old Town in 2027" in a small orange box, then sees Chiang Mai photos, Chiang Mai tourism statistics and a Chiang Mai sample. A hotel guest scanning a QR would land on a sales page, not here, so the landing mainly serves search and press.

1. **P0 · M — Give it one primary action.** Until the pass is on sale: an email capture ("Tell me when Phuket Old Town opens"). After: a button to the pass sales page. Today the only clickable things are "See a sample Routte" (a Chiang Mai sample), "For business" and footer links.
2. **P0 · S — Language default.** Remove the forced Thai default on this page; use the device language and keep Thai for Thai devices. English-speaking visitors currently get Thai copy and must find the small TH/EN toggle.
3. **P0 · L — Content contradicts the message.** The one Phuket line sits above Chiang Mai photos (Wat Chedi Luang, Doi Suthep), the 9.36 M Chiang Mai visitor statistic and a Nimman sample. Replace with Phuket Old Town material, or cut the page down to the pass offer (see top 5).
4. **P1 · S — The hero says nothing about what is sold.** "The last time you typed… *Where to today?*" needs context to land, and the first line of the English version reads like a leftover. A first-glance line like "Four stops, one neighbourhood, one pass" says it faster.
5. **P1 · S — Fake button.** The sample card's "Start Routte →" looks tappable and does nothing. Remove it or link it.
6. **P1 · M — Merchant pitch before traveller value.** The ฿90/฿10 split, "Routte for Venues · coming soon" and "Join free" are for venues and take roughly a third of the page. Move them to partner.routte.to.
7. **P1 · S — "Nothing to download or sign up for yet"** (the closing card) is an honest dead end. Pair it with the email capture from #1.
8. **P2 · S — Tap targets.** Language toggle is 28 px high; inline text links are 20 px; footer links 15 px (all under the 44 px guideline).
9. **P2 · S — Desktop.** The hero copy fills the left half with a large empty top band (`landing-d-en.png`); the page is a long single column of small text at 1440 px.
10. **Typography/contrast:** hierarchy is strong (display sizes, orange accent). Muted grey body copy on near-black is borderline at 13 px; the photo credit paragraph (11 px) is hard to read.

## 2. `/launch` — cancellation notice

Screens: `launch-m-th/en.png`, `launch-d-th/en.png`, `launch-ticket-notfound-m-en.png` (crash, finding 1).

**Verdict.** Clear and calm: the headline says what happened, the second box answers "did I register?". Thai reads naturally. Missing: any next step for the visitor beyond "back to routte.to".

1. **P0 · S — Fix the `?t=` crash** (finding 1).
2. **P1 · S — The page promises "we're emailing everyone who registered".** Make sure that email actually goes out before this ships, or soften the sentence.
3. **P1 · S — Offer the email capture** from landing #1 here too; visitors on this page are the warmest audience.
4. **P2 · S —** The ticket-holder card is only visible with a valid code; consider showing "Cancelled" for any `?t=` that does not resolve, instead of silently doing nothing.

## 3. `/demo` (sample Routte)

Screens: `demo-m-en/th.png`, `demo-d-en/th.png`.

**Verdict.** The best-built storytelling screen: "Sample" badges are honest, "Why Routte picked this" is a strong pattern. But it is a Chiang Mai/Nimman sample and its sticky button is a dead end.

1. **P0 · S — "Sign up to make yours" goes to `/auth`, which now shows the "Routte lives in the app" wall.** Send web visitors to the email capture or the pass page.
2. **P1 · M — Replace the sample with a Phuket Old Town day** (or reuse the pass stops), so the demo previews the thing being sold.
3. **P2 · S —** The sticky button covers the lower part of the first card while scrolling; add bottom padding or fade.

## 4. Legal and support: `/privacy`, `/terms`, `/support`, `/how-routte-chooses`, `/data-terms`

Screens: `privacy-*`, `terms-*`, `support-*`, `how-chooses-*` (en and th), `data-terms-*`.

**Verdict.** Readable, consistent shells. Content is out of date for the new product, and the contact is personal.

1. **P0 · S — Personal Gmail as the contact** (finding 2).
2. **P0 · M — No pass terms.** Nothing covers one-off pass purchases: validity period, what "store value" means, refunds, unused stops, who the seller is. The existing refund text is about scan-to-pay charges in the old app. This is the biggest trust gap before paying (see §13).
3. **P1 · S —** Terms and support still describe Routte Pro and the member app.
4. **P2 · S —** The "Back" control is 16 px tall (hard to hit on a phone); legal footer links are 15 px.

## 5. `/data` (Routte Data) and `/data-terms`

Screens: `data-m-en.png`, `data-d-en.png`, `data-terms-*.png`.

**Verdict.** A coherent B2B one-pager, now `noindex` and off the nav. It still carries "AI-planned days" claims and ฿15,000 / ฿9,000 prices that no longer match the direction.

1. **P1 · S —** Decide whether this page should stay public at all; if it stays, remove the "AI-planned days" wording and prices until the data product is real.
2. **P1 · S —** `/data-terms` shows the personal Gmail (finding 2).

## 6. SEO pages (5)

Screens: `seo-chiangmai-*`, `seo-personalized-*`, `seo-aiplanner-*`, `seo-bangkok-*`, `seo-lampang-*` (mobile and desktop).

**Verdict.** Tidy template; copy is now neutral. Content and promise still disagree: the page is about a Chiang Mai day while the line under it says Phuket 2027, and there is no action except "See a sample Routte".

1. **P0 · M — Retarget the SEO set at Phuket** (Old Town day, "things to do in Phuket Old Town", hotel-recommended pass) and put the pass or email capture on every page.
2. **P1 · S —** The Chiang Mai page's H1 and body now contradict each other ("A Chiang Mai day…" / "Phuket Old Town comes first").
3. **P2 · S —** FAQ is a native `<details>` list with a tiny "+" glyph; OK, but the tap area is the whole row (good) and the answer text is 14 px grey.

## 7. `/r/:id` shared route (missing state)

Screens: `shared-route-missing-m-en.png`, `-d-en.png`. A real route could not be loaded (no backend).

**Verdict.** The missing-link state is clean and has one CTA ("Plan your own day"), but that CTA also leads into the app wall.

1. **P1 · S —** Point "Plan your own day" at the landing's primary action instead of the app.
2. **P2 · S —** Heavy empty space on desktop; fine for an error state.

## 8. App wall (any in-app path, e.g. `/home`)

Screens: `app-wall-m-en/th.png`, `app-wall-d-en/th.png`.

**Verdict.** Honest, but the title ("Routte lives in the app") and body ("Nothing to download for now") contradict each other, and the only action is "Back to routte.to".

1. **P1 · S —** Retitle ("Not open yet") and add the email capture.
2. **P2 · S —** Add the logo; the screen is an unbranded dark void.

## 9. 404 and `/pay-return`

Screens: `404-m-en.png`, `404-d-en.png`, `pay-return-m-en.png`, `pay-return-d-en.png`.

**Verdict.** 404 is the framework default ("Oops! Page not found" on a different grey from the rest of the site). `/pay-return` still says "close this page and head back to the Routte app".

1. **P1 · S —** `/pay-return` belongs to the old app checkout. The pass flow needs its own success page (buy → "check your email" + resend) and cancel page; this is a conversion-critical gap (top 5).
2. **P2 · S —** Brand the 404 (logo, same background, link to the pass page).

## 10. Pass sales `/pass/:slug`

Screens: `pass-sales-m-en/th.png`, `pass-sales-d-en/th.png`, `pass-sales-checkout-error-m-en.png`, `pass-sales-nomock-notfound-m-en.png`.

**Verdict.** The core is right: Vibe, ฿1,290 against ฿1,550, four stops with time and what you get, one big Buy button. A hotel guest understands it in under five seconds. It is also text-only and thin on trust.

1. **P0 · M — No imagery.** A travel purchase with no photos of the places, the street or the food. One hero photo plus a thumbnail per stop is the single biggest visual lift.
2. **P0 · M — Trust block before the Buy button.** Add: who sells this (company name, tax ID), what "store value" means ("you spend ฿1,550 of food and crafts at the four partners; unused stops are not refunded/are refunded: decide"), validity period (days from first use? expiry date), refund policy, VAT included, support contact, payment methods (cards now, PromptPay later), "pay securely with Stripe".
3. **P1 · S — Raw partner code shown to the guest.** "Your hotel's recommendation · hotel-demo" displays the ref code. Resolve it to the partner's display name (or hide it).
4. **P1 · S — Checkout error overlaps content.** The red error appears over the stop card behind the sticky bar (`pass-sales-checkout-error-m-en.png`). Show it inside the bar's container with its own background, and offer "Email me the link instead".
5. **P1 · S — Date and party size.** "Valid from" and how many people the pass covers are not stated (one person? two?). A hotel guest will ask immediately.
6. **P1 · M — "Why this day" before "what you get".** Lead the stop list with the story hook (the hand-drawn Thalang kopi counter), then the menu; the current cards read as a price list.
7. **P2 · S — Desktop** is a single 560 px column with a 1000 px wide floating Buy bar (`pass-sales-d-en.png`); constrain the bar to the column and add a side image on wide screens.
8. **P2 · S —** Thai typography and copy read naturally; the section label "ไวบ์" (Vibe) could use a Thai gloss on first use.
9. **Safe area *(code)*:** the sticky bar uses `env(safe-area-inset-bottom)`; the page bottom padding (`pb-36`) leaves room for it.

## 11. Pass wallet `/pass/w/:token`

Screens: `pass-wallet-initial-m-en/th.png`, `pass-wallet-1redeemed-m-en/th.png`, `pass-wallet-all-d-en.png`, `pass-wallet-notfound-m-en.png`, `pass-guestbook-saved-m-en/th.png`.

**Verdict.** Logical and complete: progress bar, four stop cards each with story, Directions and Redeem. But it shows everything at once, treats all four stops as equal, and lets a guest start a redemption from the sofa.

1. **P0 · S — Guard the Redeem button.** Add an "Are you at the venue with staff?" confirmation (and optionally a distance check) before generating the code. An accidental tap at home burns the code and confuses the day.
2. **P1 · M — Show "next stop" first.** Collapse stories for future stops; open the next one with Directions and Redeem prominent. The current page is ~2,000 px of equal cards on mobile.
3. **P1 · S — Date format.** "Valid from 2026-12-02" is an ISO date; format it per language ("2 Dec 2026" / "2 ธ.ค. 2569").
4. **P1 · S —** After the last stop is redeemed, the page should celebrate and lead with the Recap Card rather than keep Redeem buttons alive.
5. **P1 · S — Offline.** The wallet loads from the network each time; in a basement café with poor signal it fails to a "can't find this pass" page (`pass-wallet-notfound-m-en.png`). Cache the last good wallet and say "you're offline" instead.
6. **P2 · S —** The guestbook box appears inline under a redeemed stop; consider a prompt after the redeem success screen where the guest is already looking.
7. **P2 · S —** "Directions" opens Google Maps in a new tab; fine. Add a one-line "Open in Apple Maps" for iOS.
8. **P2 · S — Contact.** The footer shows `support@routte.to`, which needs to exist (finding 2).

## 12. Redeem screen, success, expired, offline

Screens: `pass-redeem-live-m-en/th.png`, `pass-redeem-sliding-m-en/th.png`, `pass-redeem-success-m-en/th.png`, `pass-redeem-30s-m-en.png`, `pass-redeem-expired-m-en.png`, `pass-redeem-offline-m-en.png`.

**Verdict.** The live state works as intended: big code, ring countdown, ticking clock, moving stripes, slide-to-confirm. It is obviously "live". The failure states are weaker than the happy path.

1. **P0 · S — States that are not live still say "LIVE" and "Show this screen to the staff".** On *expired* and *offline* the clock keeps ticking under a "LIVE" label, and the staff instruction remains. Hide the LIVE chip and staff line when there is no valid code; show a calm, high-contrast message.
2. **P1 · S — Contrast.** The error and "expired" text is dark red on near-black (`pass-redeem-expired-m-en.png`), low contrast; use a lighter red and a larger size, with an icon.
3. **P1 · S — Staff cannot verify the guest actually slid.** The code is shown but staff have nothing to compare with the merchant side. When the merchant app/live view exists, show the guest the same confirmation ("Kopi Counter confirmed ✓"). Until then keep "staff: watch the guest slide" but also show the stop and amount very large at the top.
4. **P1 · S — Slide gesture is the only confirm.** It is keyboard-reachable, but a short guest hesitation looks like failure; add a faint animated chevron hint and a minimum travel label ("Slide all the way").
5. **P2 · S — Stripe seam.** The drifting stripes visibly jump every 3.2 s because the loop distance does not match the stripe period (seam at x≈120 in the screenshots). Match the loop to the period.
6. **P2 · S — Success screen** fades in over the stripes; remove the stripes after success so the check mark and the menu read at a distance.
7. **P2 · S — Countdown ring and 90 s text** are good; add a "Get a new code" shortcut at 10 s, not only after expiry.
8. **Safe area *(code)*:** top and bottom padding use `env(safe-area-inset-*)`; verify the close button against the iOS notch on a real device.

## 13. Recap Card

Screens: `pass-recap-partial-m-en/th.png`, `pass-recap-full-m-en.png`, `pass-recap-full-d-en.png`, full image: `recap-card-1080x1920.png`.

**Verdict.** The PNG is good: strong type, Vibe name, four stamps, readable at Story size. The sheet around it is plain.

1. **P1 · S —** The card has no hook for the viewer who sees it on Instagram: add the pass URL or a short QR ("Do this day: routte.to/pass/…"), and the partner hotel/creator ref in the link.
2. **P1 · S —** Add the date and the first name (optional) and the total value experienced ("฿1,550 of Old Town").
3. **P2 · S —** Hollow stamps for unredeemed stops look unfinished in the partial card; offer the recap only when all stops are done, or label as "so far".
4. **P2 · S —** Thai uses the same Latin place names; fine for now, but the stop names should be bilingual when the data has them.

## 14. Trust signals before paying (cross-cutting)

| Signal | Status today |
|---|---|
| Price clear (฿1,290 vs ฿1,550) | Yes, strongest part of the page |
| Who sells it | Not stated |
| VAT included | Not stated |
| What "store value" means, expiry, unused stops | Not stated |
| Refund policy | Only for the old scan-to-pay flow |
| Terms/privacy link on the sales page | None (only in the global footer of other pages, not on `/pass/*`) |
| Photos / social proof / hotel name | None (code is shown, not name) |
| Payment security cue | Only "Pay once with a card" |
| Support contact | Personal Gmail (legal) or an unconfirmed support@ address (pass) |

## Top 5 changes for conversion

1. **Make the pass page sell with proof (P0, M).** Add one hero photo and a thumbnail per stop, a trust block (seller, VAT included, validity, refund, support) and Terms/Privacy links on `/pass/:slug`. This is where the money is decided, and today it is the weakest-trust page on the site.
2. **Give every other page one action (P0, M).** Landing, demo, app wall, SEO pages and the 404 all end in a dead end. Until the pass is live: one email capture. After: one button to the pass page.
3. **Fix the language and the content mismatch (P0, S–L).** Stop forcing Thai first on the landing (S); then replace Chiang Mai content with Phuket Old Town, or reduce the landing to the pass offer (L).
4. **Build the post-payment loop (P1, M).** Replace `/pay-return` with a pass success page ("check your email", resend link, add-to-home-screen hint) and make the wallet load offline. A paid guest who cannot find the link is a refund and a bad review.
5. **Harden the redeem moment (P0/P1, S).** Confirm "I'm with staff" before generating a code, hide "LIVE" and the staff line when the code is not live, improve error contrast, and show the stop and amount very large. This is the moment the merchant sees; if it feels shaky, merchants stop supporting the pass.

*(Also do first: the `/launch?t=` crash and the personal Gmail contact — findings 1 and 2.)*
