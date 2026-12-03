# A4 — parity QA, TH and EN (iPhone 17 Simulator, 2026-12-03)

![overview](overview.png)

| Screen | EN | TH | Notes |
|---|---|---|---|
| Sign in | ok | ok | Terms and Privacy links present |
| Home (empty and with a saved pass) | ok | fixed | TH pass strip showed the English route title; both titles are now saved |
| Generating | ok | ok | |
| Route | ok | ok | Stop text is the English debug sample |
| Route map | ok | ok | Same |
| Walk Mode, location refused | ok | ok | Location granted was covered in A2, not repeated |
| Pass wallet, opened by link (also signed out) | ok | ok | Mock pass |
| Redeem, Recap Card, share, account, notifications | ok | ok | See `docs/flutter-a3/` |
| My passes, delete-account dialog | — | — | Not repeated; see `docs/flutter-p0/` |
| App icon | fixed | | Was the Flutter default; now the v1.0 icon |
| Launch screen | fixed | | Plain dark background instead of the white Flutter template. v1.0's splash image is a template placeholder, so it was not copied |

v1.0 side-by-sides for the ported screens are in `docs/flutter-a2/` and `docs/flutter-p0/`.

## Open before release
- Home hero is now a CC0 Soi Rommanee photo (see `apps/routte_flutter/assets/images/CREDITS.md`). The screenshots on this page predate it; see `docs/flutter-p0/` for the new Home.
- Not tested with real data: purchase, `my_passes`, offline cache round trip, `delete_account`, saving the push token, a real push, a real Phuket generation.
- Not tested on a device: haptics, universal links, signing with the Push Notifications capability (`aps-environment` is `development`).
- Hidden by decision: Explore, Passport, scan-to-pay, Pro and purchases.
