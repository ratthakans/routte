# App Review notes

Paste the block into App Store Connect → App Review Information → Notes (limit
4,000 bytes). Replace every `<…>`; the credentials go in the sign-in fields, not
in this repository.

```
WHAT THE APP IS
Routte sells the Route Pass: four stops at real shops in Phuket Old Town,
Thailand. The buyer visits each shop and receives the item listed on the pass
(food, drink or an activity) in person.

HOW TO SEE A PASS WITHOUT BUYING
1. Sign in with the demo account in the Sign-In Information fields.
2. On the home screen tap "Find the pass you bought" (or "Open my pass").
3. Tap the pass to open the wallet: the stops, what you get at each, directions.
4. Tap "Redeem this stop", then "I'm with staff", then slide to confirm. A
   full-screen confirmation with a running clock appears; at a shop, staff read
   it. No shop staff or location is needed for this demo pass. Each stop can be
   redeemed once.
Direct link to the same pass, with no sign-in: <DEMO_PASS_LINK>

WHY PAYMENT IS ON THE WEB (Guideline 3.1.3(e))
The Route Pass pays for physical goods and services consumed outside the app, at
shops in Phuket. Under 3.1.3(e) these are not sold through In-App Purchase.
"Buy the pass" opens routte.to in the browser, where payment is taken by card
through Stripe. The app itself takes no payment and sells no digital content.

DELETING AN ACCOUNT (Guideline 5.1.1(v))
Home → person icon (top right) → "Delete account" → "Delete my account". The
account is deleted immediately from inside the app.

PERMISSIONS
Location (while using): starts a walking day where you are and shows distances.
The app works if you decline.
Notifications: asked only when you turn them on in the Account sheet.
```

## Setting up the reviewer path (needs the user's go; not done)

The block above is only true after these exist on the live backend:

1. A demo account (email + password, email confirmed) used for review only.
2. A **paid order for that email** that cost nothing, with an expiry months
   ahead. `my_passes()` then returns it on sign-in.
3. `<DEMO_PASS_LINK>`: `https://routte.to/pass/w/<wallet_token>` for that order
   (needs the AASA file from #52 live to open the app). Fallback:
   `routte://pass/w/<wallet_token>`.

Care needed:
- Redeeming creates real redemptions: it can push to the shop's owner and create
  a payout line. Put the demo order on a demo route with test venues, or have
  Admin void those lines.
- Stops cannot be redeemed twice. Reset or replace the order before each
  resubmission.
- Delete-account testing removes the demo account. If the reviewer deletes it,
  recreate it; a second throwaway account avoids that.

Alternative not recommended: a built-in demo mode. 2.1(a) allows it only with
Apple's prior approval and it must show the full app; it also needs new code.

## Rule references

Checked against developer.apple.com on 2026-12-03. 3.1.3(e) "Goods and Services
Outside of the App" is the rule that applies. **3.1.5 is now "Cryptocurrencies"**,
so it is deliberately not cited. The 2.1(a) and 3.1.3(e) text was read verbatim;
5.1.1(v) was read only in summary.

## Account deletion, for our own reference

`delete_account()` deletes the auth user; the app then clears saved passes and
signs out. Purchase records are tied to the buyer's email, so an emailed wallet
link keeps working after deletion — the privacy policy should say what is kept.
