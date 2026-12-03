# Routte 2.0 (Flutter) — App Store submission pack

Draft. Nothing here has been submitted, uploaded to TestFlight or tried with a
production account.

| File | What it is |
|---|---|
| [review-notes.md](review-notes.md) | App Review notes: reviewer path, web payment, account deletion |
| [store-listing.md](store-listing.md) | Name, subtitle, description, keywords, what's new (EN, TH) |
| [screenshots/](screenshots) | 6.9" (1320×2868) and 6.5" (1284×2778), EN and TH |
| [test-checklist.md](test-checklist.md) | To run once a test account exists |

## Open items

- **Reviewer path (item 1): open.** It needs a demo pass in production, which
  waits for the user's go and a test account. Until then the review notes'
  demo-account steps are not true yet.
- **Screenshots with the sample pass (item 6): open**, left as drafts until a
  real pass exists.

## Fix or decide before submitting

| # | Item | Why | Who |
|---|---|---|---|
| 1 | **No reviewer path to a pass yet.** The app's sample wallet (`mock-token`) is compiled out of release builds. | Review needs to see the pass without buying (2.1). Needs a demo account and a comped order; see review notes. | User (go), then Admin |
| 2 | ~~The free-limit screen advertises "Routte Pro, ฿249/month".~~ **Fixed:** it now points to the Route Pass ([screens](limit-screen.png)). | Pro stays hidden. | Done |
| 3 | ~~The Flutter target includes iPad.~~ **Fixed:** iPhone only (`TARGETED_DEVICE_FAMILY = 1`), as v1.0. | No iPad screenshots needed. | Done |
| 4 | **v1.0 sold Routte Pro**; 2.0 has no Pro screen and no Restore. | Anyone with a live subscription would lose the in-app way to see or restore it. | User |
| 5 | Edge functions (#50) and the web changes (#52, including the `apple-app-site-association` file) are not deployed. | Universal Links, resend-link, refunds and the merchant push depend on them. Confirm the pass is on sale on routte.to, not a waitlist. | User (go) |
| 6 | **Screenshots show the debug sample pass.** Its stops and venue names are made up. | Store screenshots must show the real product. Re-shoot with the real route before upload. | App, after 1 |
| 7 | **Third-party AI disclosure.** Route text is written by Anthropic (Claude); the privacy policy says so, but the app does not ask first. | 5.1.2(i) asks for clear disclosure and permission before sharing personal data with third-party AI; the typed brief may count. | User / App |
| 8 | Sign in with Apple (browser flow): account deletion does not revoke the Apple token. | Apple expects revocation on deletion (TN3194). | Backend |
| 9 | Upload housekeeping: no app-level `PrivacyInfo.xcprivacy`; no `ITSAppUsesNonExemptEncryption` key; App Privacy answers must be redone for 2.0. | Upload warnings or questions. | App |

**Pilot cut (decided 3 Dec 2026):** AI routes, Walk Mode, Explore, Passport and
Pro are hidden in the app (`Features.aiProduct`, [screens](../pilot-scope/screens.jpg)).
Still to redo in this pack before submitting: the making-a-day and walking text in
the listing and review notes, the Home screenshot, item 7, and whether the
location permission string stays while nothing in the pilot app asks for location.

**Redeem change (decided 3 Dec 2026):** the one-time code is gone; staff read a
live confirmation screen ([screens](../redeem-slide/screens.jpg)). The redeem
text in the listing and review notes is updated; the screenshots in this pack
predate the change.
