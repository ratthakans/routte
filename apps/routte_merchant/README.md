# routte_merchant

Routte Merchant in Flutter (iOS first) — the counter app for Route Pass venues. Bundle id is a placeholder,
`to.routte.merchant`, until the user confirms it.

Shape: two tabs, **Today** and **Money**, plus a Settings gear. The venue is assigned by Routte admin (a venue
owner signs in and the venue linked to the account appears). No deals, insights, capacity, place editing,
scan-to-pay, Stripe Connect or refunds — those stay in the React app being retired.

Shared code lives in `../../packages/routte_core` (tokens, fonts, theme, TH/EN i18n, Supabase bootstrap).

## Run

```sh
# env.json is git-ignored: {"SUPABASE_PUBLISHABLE_KEY": "<publishable key>"}
flutter run --dart-define-from-file=env.json
# no backend? sample data (debug/profile builds only, never release):
flutter run --dart-define=DEMO_MODE=true
```

## Phases

- **F1 (this)** Today: realtime redemptions with a poll fallback, wake lock while Today is open, offline cache.
- F2 fallback redeem (needs `merchant_pass_redeem(p_poi_id, p_pass_ref)`), F3 Money (statement), F4 push/sound/biometrics, F5 void/PIN/receipt.

## Data contract used (contract v2, PR #33)

- `rpc merchant_pass_today(p_poi_id)` → `{stops[], active_passes, redeemed_today[]}`
- realtime INSERT/UPDATE on `pass_redemptions` filtered by `poi_id` (owner RLS)
- `pois.claimed_by = auth.uid()` to find the venue; `rpc delete_account` (App Store 5.1.1(v))

## F4: alerts and access
- Push: raw APNs token via a small Swift channel (the backend's `send-push` talks to APNs directly; no Firebase),
  stored with `register_push_token(token, 'ios', 'merchant')`, and removed on sign-out with
  `unregister_my_push_tokens()` (all of that account's devices — the table has no client delete policy).
- A new redemption chimes once, whether realtime, the poll or a push found it (`assets/sounds/arrival.wav`,
  synthesised for this app). Settings can turn it off.
- Face ID / passcode lock (off by default; Settings). TestFlight: see `TESTFLIGHT.md` — prepared, not uploaded.

## F5: staff access
Staff share the owner's sign-in on the counter phone. With an **owner PIN** set (migration
`20261207090000_merchant_owner_pin.sql`), Today and the fallback redeem stay open; Money, Settings and account
deletion ask for the PIN, and bank details are refused by the server without it. Setting or replacing the PIN
needs the account password. Face ID can be turned on per phone for the owner area (biometrics only, no passcode
fallback); bank details still need the PIN. Until the migration is applied the app behaves as before.
