# UI rules — every Routte product

One set of rules for routte.to and the pass, the Merchant app, the admin and the member app.
Source: fix-plan-v9 §1.4 and the four UX reviews (`docs/ux-review/*`, PRs #28–#31).
A PR that breaks one of these needs a reason in its description.

## Layout and safe areas
- Sticky or fixed **headers and banners** pad the top: `pt-[env(safe-area-inset-top)]` (or the `safe-area-top` utility).
- Every **bottom sheet, fixed bar and bottom CTA** pads the bottom: `pb-[max(1.25rem,env(safe-area-inset-bottom))]`.
- Scrolling content under a bottom nav pads by **nav height + inset**: `pb-[calc(6rem+env(safe-area-inset-bottom))]`. Never `pb-24`.
- A floating nav must never cover the primary action. If the page has one main button, hide the nav or put the button above it.
- `viewport-fit=cover` on every HTML entry.

## Touch and type
- Tap targets ≥ **44×44 px** (≥ 48 on the merchant counter screens). Icon buttons get a 44px hit area even if the icon is smaller.
- Text people must read ≥ **12 px**; staff-facing numbers and menus ≥ 18 px.
- Inputs and textareas are **16 px** (`text-base`) so iOS doesn't zoom.
- Body contrast ≥ 4.5:1. No `/40`-alpha text for anything that matters.

## One action per screen
- Every page has **one primary action**, visually dominant. No page ends in a dead end: offer the next step (pass page, email capture, back to wallet).
- Upsells never sit between a success moment and its follow-up (e.g. between "done" and Share).

## States
- Every data screen has **Loading, Empty, Error (with Retry) and Offline** states. A failed fetch never shows an empty list as if nothing exists.
- Connection state is visible when it matters (wallet, redeem, merchant Today): a persistent strip while offline or reconnecting.
- Expired or invalid states drop any "LIVE" label and any instruction to show the screen to staff.

## Language
- Default to the **device language**; never force Thai. Language is in the URL on the website (`/th`, `/en`).
- **No raw English** in the Thai UI: errors map from `code` to i18n keys; server strings and enums are translated in the client.
- New strings go under the product's own namespace (`pass.*`, `merchant.*`, `shared.*`, `site.*`). Thai and English land in the same PR.

## System moments
- Confirmations use the shared dialog, never `window.confirm` / `prompt`. Destructive or money actions say what happens and to whom; the biggest ones are type-to-confirm.
- 404, update-required and closed screens are designed pages in both languages, each with a way out.

## Money and trust
- Show money from integer **satang**, formatted once (`฿1,290`), VAT-inclusive, never recomputed differently on two screens.
- Before any payment: who sells it (company, tax ID), what's included, validity, refund policy, support contact, payment methods.
- Public contact is the company address, never a personal one.

## Reuse before you build
Shared building blocks live in `src/shared/` (countdown code, redeem success, staff card, share image, open-in-maps, invokeFn, online/offline). Use them; if one doesn't fit, change it there, not in a copy.
