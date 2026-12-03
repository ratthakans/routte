# 2.0 test checklist (when a test account exists)

Not yet run. Needs: a physical iPhone with a release or TestFlight-style build, a
test account, a test order, and the deploys in [README](README.md) item 5. Run in
Thai and English. Note device, iOS and build number.

## 1. Buy on web → open in app
- [ ] "Buy the pass" on Home opens the sales page in Safari
- [ ] A purchase (test mode) shows the wallet in "waiting for payment", then ready
- [ ] The purchase email has the https link and the `routte://` link
- [ ] Both open the wallet in the app, signed in and signed out
- [ ] The pass ref matches the order in Admin
- [ ] A link with `?ref=` keeps the ref through to the order

## 2. My passes
- [ ] Sign in with the purchase email on a fresh install → the pass appears
- [ ] Stop progress and ref are right
- [ ] A different account does not see it
- [ ] An unconfirmed email does not see it
- [ ] A refunded order shows as refunded and cannot be redeemed
- [ ] Sign out clears saved passes

## 3. Redeem, online
- [ ] "I'm with staff", slide: the live screen shows with a running clock, venue, stop number and set-menu item; haptic on a real phone
- [ ] Merchant app gets the push (after `send-push` is deployed)
- [ ] The same stop cannot be redeemed again
- [ ] A short slide does nothing
- [ ] Account passes (signed in) and wallet-link passes both redeem
- [ ] Staff manual redeem with the pass ref works and shows in the wallet
- [ ] Share after redeeming carries the route link with the ref

## 4. Offline
- [ ] Open the wallet once, then airplane mode: it opens, marked as saved
- [ ] Stops, menu and directions are readable
- [ ] Redeem fails with a clear message and nothing is spent
- [ ] Signal drops during the slide: no double redemption; sliding again shows the live screen only if the stop was just recorded
- [ ] Back online, the wallet refreshes

## 5. Delete account
- [ ] Account sheet → Delete account → confirm; returns to sign-in
- [ ] Saved passes are gone from the phone
- [ ] Signing in again with the old password fails
- [ ] Works for email, Google and Apple accounts
- [ ] Note what an old emailed wallet link does afterwards

## 6. Universal Links (device only)
- [ ] `https://routte.to/.well-known/apple-app-site-association` returns JSON, no redirect
- [ ] From Mail and Notes, `/pass/w/…`, `/th/pass/w/…`, `/en/pass/w/…` open the app
- [ ] App closed and app already running
- [ ] `/pass/<slug>` (sales page) stays in the browser
- [ ] Without the app installed, the link works on the web

## 7. Push (device only)
- [ ] No prompt until notifications are turned on in the Account sheet
- [ ] Allow → a token is stored with `app = member`
- [ ] A test push arrives in foreground, background and closed
- [ ] Deny → the sheet offers Settings
- [ ] Sign out → no more pushes
- [ ] The distribution build carries the production `aps-environment`

## 8. Analytics
- [ ] A release build records the five pass events, signed in and as a guest
- [ ] No wallet token, email or name in event properties

## 9. Before upload
- [ ] The free-limit screen no longer mentions Pro
- [ ] No Explore, Passport or Pro entry anywhere
- [ ] Update from v1.0 over the top: launches, no crash, icon correct
