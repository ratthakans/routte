# Route Pass P0 backend contracts (migrations applied; edge functions not deployed)

Migrations (both applied to Supabase): `supabase/migrations/20261205090000_pass_p0_edges.sql` and `20261205090100_pass_p0_edges_grants.sql` (anon can no longer execute the admin RPCs). Edge code: `pass-resend-link` (new), `pass-refund`, `stripe-webhook`, `send-push`, `generate-route` (changed), `_shared/passEmail.ts` (new, tested).
All money is integer satang. Errors from RPCs come back as `error.message` = the code listed.

## Staff / merchant
- `merchant_pass_redeem(p_poi_id uuid, p_pass_ref text)` → the `pass_redemptions` row (`confirmed_by = auth.uid()`, `manual = true`). Caller must own the venue (`pois.claimed_by`) or be admin. The pass ref is the **8 characters shown in the wallet as `order.ref`** (first 8 hex of the order id, upper case); spaces/dashes ignored; a full id also works. Rate limit 20/min/user. Errors: `not_staff` (42501), `too_many`, `bad_ref`, `pass_not_found`, `ambiguous`, `wrong_venue`, `already_redeemed`.
- `merchant_set_payout_account(p_poi_id, p_bank, p_account_name, p_account_no, p_tax_id default null)` → void (staff). Venues are paid by bank transfer; admin payout totals/CSV read this.

## Member / web
- `pass_wallet(p_token)` unchanged, plus `order.ref`.
- `my_passes()` → a list of rows (newest first) for the signed-in account's **confirmed** email (paid or refunded orders): `wallet_token, title_en, title_th, status, expires_at, route_slug, stops_redeemed, stops_total, order_id, ref, buyer_name, amount_satang, created_at`. `wallet_token` is stable per account and order and works everywhere an emailed token does (`pass_wallet`, `pass_redeem_*`, `pass_guestbook_add`, `/pass/w/<token>`, `routte://pass/w/<token>`); it stops working if the account's email no longer matches the buyer's.
- `my_pass_wallet(p_order_id)` → the same JSON as `pass_wallet`, for an order the signed-in email owns (null otherwise).
- `my_pass_redeem(p_order_id, p_stop_id)` → the account version of `pass_redeem` (below). The older `my_pass_redeem_start` / `my_pass_redeem_confirm` are **deprecated**.
- `pass_resend_link(p_email text)` → always `{ok: true}` (anon allowed). Limits: 3 per email and 10 per IP per hour; over the limit it silently does nothing. Emails every live (paid, unexpired) wallet link for the address, each with the https link and the `routte://pass/w/<token>` link. The stripe-webhook purchase email has both links too.

## Analytics (guests allowed)
- `track_pass_event(p_name text, p_props jsonb default '{}', p_wallet_token text default null)` → `{ok}`. Only `pass_buy_click`, `pass_redeem_started`, `pass_redeemed`, `pass_wallet_opened`, `pass_redeem_failed`. A valid wallet token is required for all but `pass_buy_click` (an invalid token is refused even there). Limits: 120/hour/IP and 200/hour/order. Personal-looking keys (token, email, name, phone) are stripped, props over 2 KB are dropped, and the server adds `order_id` from the token. Inserts into `analytics_events`.

## Walk Mode
- `generate-route` no longer has the 31 January 2027 cutoff: a free member's Walk Mode is open with no end date (still capped per day by `WALK_FREE_DAILY`, not counted against the monthly allowance). The `walk_pro` error is no longer returned; the `WALK_FREE_UNTIL` secret is unused.

## Public reads (routte.to; anon allowed)
- `pass_routes_public()` → jsonb array of the **live** routes only (never draft or paused), each in the same shape as `pass_route_public(slug)` (slug, title_th/en, area, price_satang, stops, ...), ordered by city, area, vibe. Empty array when none.
- `partner_public(p_ref text)` → **text**: the partner's display name, or null for an unknown or inactive ref (ref is matched lower-case). Never rates, contacts or bank details.

## Redeeming a stop (single step, 3 Dec 2026; migration `20261207110000`, not applied)
There is **no one-time code any more**. The guest taps "with staff", slides to confirm, and the live success screen is what staff look at; the merchant app receives the same redemption (push + realtime).
- `pass_redeem(p_token text, p_stop_id uuid)` (anon + authenticated, wallet token) and `my_pass_redeem(p_order_id uuid, p_stop_id uuid)` (authenticated, the signed-in account's confirmed email) → `{ok: true, redemption_id, redeemed_at}` or `{error}`: `not_found`, `not_paid`, `expired`, `wrong_stop`, `already_redeemed`, `too_many`.
- Limit: 6 attempts per order and stop per 10 minutes (`too_many`). A stop is redeemed once (unique per order and stop); a stop an admin voided can be redeemed again.
- Each redemption writes an `admin_actions` row (`pass.redeem`) and pushes to the venue.
- **Deprecated, still working** for shipped clients: `pass_redeem_start` / `pass_redeem_confirm` and the `my_` versions.
- What this changes for fraud: the server no longer sees anything that proves staff were present. Anyone holding the wallet link can redeem from anywhere; the venue's push and admin void are the backstop.

## Admin
- `admin_pass_void_redemption(p_redemption_id uuid, p_reason text)` → `{ok, payout: 'none'|'line_removed'|'clawback_queued'}`. Errors: `reason_required`, `not_found`, `already_voided`.
- `admin_pass_manual_redeem(p_order_id uuid, p_stop_id uuid, p_reason text)` → `{ok, redemption_id, payout: 'ok'|'needs_payout_fix'}`. Errors: `reason_required`, `not_found`, `not_redeemable`, `wrong_stop`, `already_redeemed`.
- `admin_pass_resend_link(p_order_id uuid)` → `{ok}`. Errors: `not_found`, `not_paid`, `email_not_configured`.
- `admin_get_pass_settings()` → `{seller_tax_mode: 'individual'|'company'}`; `admin_set_seller_tax_mode(p_mode text)` → void (audited).
- `admin_payout_build` (replaced): WHT only in `company` mode for `is_juristic` partners; nets open clawbacks into the run as negative `kind = 'clawback'` lines. `admin_payout_totals(p_run_id uuid)` → per payee `{payee_id, name, lines, gross_satang, wht_satang, net_satang, bank, account_name, account_no, tax_id}`.
- Refund (`pass-refund`) now calls `_pass_apply_refund_clawback`: the partner commission shrinks to what the remaining amount earns; the payout line is reduced if its run is a draft, otherwise a clawback is queued for the next run. Merchants keep payouts for stops already redeemed.
- Direct admin writes to `pass_routes`, `pass_route_stops`, `partners` and `partner_payout_accounts` are audited by trigger (`route.save`, `route.stop`, `partner.save`, `partner.payout_account`; bank numbers are never logged). `pass_orders`, `pass_redemptions`, `payout_runs` and `payout_lines` are now read-only for admins from the client: writes go through the RPCs above and the edge functions.

## Push
- `device_tokens.app` (`member` | `merchant`); `register_push_token(p_token, p_platform default null, p_app default 'member')`.
- Trigger on `pass_redemptions` insert: pushes `{title: 'Pass redeemed', body: '<stop title> · HH:MM'}` to the venue owner's merchant devices (`send-push` with `app: 'merchant'`; iOS bundle `APNS_BUNDLE_ID_MERCHANT`). No guest details in the push.

## Still to switch on (needs a separate go from the user)
Deploy `pass-resend-link`, `pass-refund`, `stripe-webhook`, `send-push`, `generate-route`; set `APNS_BUNDLE_ID_MERCHANT`. Until then the resend calls reach a function that does not exist and fail silently, the redemption push goes through the old `send-push`, refunds do not run the commission clawback, and Walk Mode still has its old cutoff.

## Payments and attribution (3 Dec decisions)
- `pass-checkout` offers `card` and `promptpay` (THB). PromptPay completes the session unpaid; the order is marked paid, and the wallet email sent, only on `checkout.session.async_payment_succeeded`. `async_payment_failed` / `expired` close a pending order. The Stripe webhook endpoint must subscribe to both async events, and PromptPay must be activated on the Stripe account.
- Partner ref is first touch within 30 days (web `captureRef` in `src/lib/pass.ts`). The server takes the ref the client sends at checkout and snapshots the partner on the order.
