# Plan: member app → Flutter, routte.to → Next.js with an app download page

Approved 3 Dec 2026 (see Decisions in `docs/direction-v9.md`). The deploy hold applies throughout: no merge to `passport-phase1`, no App Store submission, no domain switch without a go.

## Where things stand now

| | Today | Note |
|---|---|---|
| Member app (App Store 1.0, `to.routte.app`) | **React + Capacitor**, not Flutter | Flutter so far exists only as visual prototypes (scratchpad). An earlier Flutter app was dropped in Jun 2026 (tag `archive/flutter-app`). |
| routte.to | **Vite + prerender** (`src/web`, `web.html`, `scripts/prerender.mjs`) | Never Next.js in git history. Moving to Next.js is a new migration, not a return to an old setup. |
| Merchant app | React + Capacitor | **To be rebuilt in Flutter** (decision 3 Dec): Workstream C, scoped after the product review. Shares a Flutter package (tokens, fonts, Supabase client, i18n) with the member app. |
| Admin | React (admin.routte.to) | Unchanged. |
| Direction v9 | Route Pass bought and used **on the web with no download** (hotel QR); member app paused; App Clip in Q2 2027 | This plan changes v9: it gives the app a role again. |

## Recommended shape (hybrid)

- **Website (Next.js)** stays where a pass is bought and used without a download (hotel QR → buy → wallet → redeem). It adds a **Get the app** page, and every wallet/route page offers "Open in app".
- **Flutter app** is for people who come back: a Home made in the v1.0 look with the current direction, the pass wallet and Dynamic Redeem Screen inside the app, Recap, Passport, and the AI route features if they stay.
- Rejected option: app-only purchase. Hotel guests scanning a QR would have to install an app before paying, which is where conversion drops. Apple allows Stripe/Apple Pay for real-world services, so the pass doesn't need in-app purchase either way.

## Workstream A — Flutter member app (routte-app session)

| Phase | Time | Scope | Done when |
|---|---|---|---|
| A0 Setup | 1 wk | Flutter project in the repo (`apps/routte_flutter`), bundle id `to.routte.app` (keeps the listing and reviews), `supabase_flutter`, design tokens from the v1.0 look, **Anuphan bundled in all weights** (fixes the light Thai bold seen in the prototypes), TH/EN i18n, CI build to TestFlight | An empty app signs in on TestFlight |
| A1 Core | 2–3 wk | Sign-in (Apple, Google, email), Home (approved design), pass wallet + Dynamic Redeem Screen on the same RPCs as the web (`pass_wallet`, `pass_redeem_start/confirm`), Universal Links from the wallet email (`routte.to/...` opens the app) | A pass bought on the web opens and redeems in the app |
| A2 Routes | 2–3 wk | Generating (same edge function), RouteView + map (`flutter_map` with the same tiles as Leaflet), Walk Mode (location), Explore, Passport/QR | Feature parity with React 1.0.1 |
| A3 Platform | 1–2 wk | Push (APNs/FCM), haptics, share, Recap Card image, RevenueCat Flutter SDK if Pro stays | Everything 1.0 had |
| A4 Ship | 1 wk | Parity QA in Thai and English, App Review notes, submit **2.0** (only on go) | In review |

About 8–10 weeks for one session. Meanwhile the React member app gets bug fixes only, and the React Home redesign is **paused** (its branch is kept).

## Workstream B — routte.to on Next.js (routte-website session)

| Phase | Time | Scope | Done when |
|---|---|---|---|
| B1 Port | 1–2 wk | Next.js App Router project (`apps/web`) on a separate Vercel project/preview: port landing, legal, SEO pages, `/data`, `/launch`, `/pass/:slug` with `/th` `/en`, sitemap, hreflang, the same redirects | Preview matches today's site page for page |
| B2 Download page | 2–3 days | `/th/app` + `/en/app`: App Store badge, QR for desktop visitors, Android "coming soon" (or Play badge), Smart App Banner (`apple-itunes-app` meta) on every page, `/.well-known/apple-app-site-association` for Universal Links | Phone tap → App Store; desktop → QR |
| B3 Pass pages | 1–2 wk | Move the pass wallet / redeem / recap web pages (now in the React SPA) into Next.js, with "Open in app" | Buy → wallet → redeem works on the preview |
| B4 Cutover | 2–3 days | Switch the routte.to domain to the Next.js project (only on go); keep admin/partner hosts as they are | Live, old routes redirect |

About 4–6 weeks, in parallel with A. Quick win: the download page alone could ship on the current Vite site in about a day, if the app is needed before the migration ends.

## Other effects

- **Backend:** no new tables. The app and web share the Supabase RPCs and edge functions. Needs: Apple Associated Domains, and app links added to the wallet email.
- **Merchant app / admin:** no change.
- **Direction doc:** `docs/direction-v9.md` needs an update ("member app returns in Flutter; App Clip phase replaced or kept").
- **Risks:** a long Flutter rewrite while the web is the revenue path; two app codebases during the transition; App Review of 2.0; Thai typography in Flutter needs care (fonts, no letter-spacing).

## Decisions needed before work starts

1. Where a pass is bought: **web + app (recommended)** or app only?
2. Website: **Next.js migration** as asked, or keep the current Vite site and just add the download page?
3. The React Home redesign: drop it (Flutter gets this design) or finish it for the current app?
4. Android in this round, or iOS first?

## Status (end of 3 Dec 2026)

| Workstream | Open PRs (stacked, none merged) | State |
|---|---|---|
| A Flutter member app | #41 A0 → #46 A1 → #49 A2 → #56 P0 → #57 A3 → #58 A4 → #61 backend wiring | Feature-complete for the pilot; 2.0 not submitted |
| B routte.to on Next.js | #42–#48 B1–B4 prep → #52 P0 → #54 P1 | Preview only; no Vercel project or domain change |
| C Flutter merchant app | #55 F1 Today → #60 F2 fallback redeem | F3 Money and F4 push in progress |
| Admin (React) | #53 P0 | P1 in progress |
| Backend | #50 (migrations **applied** 3 Dec on the user's go), #51, #59 | Edge functions from #50 **not deployed**; push secret rotation (#59) pending |

Product review behind the P0 lists: `docs/product-review-2026-12-03.md`.
