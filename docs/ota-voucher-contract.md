# OTA voucher → pass: the backend the web needs before it can issue wallets

Today `/<lang>/pass/redeem-voucher` (behind `NEXT_PUBLIC_OTA_HANDOFF`, off) only composes an email to support. Real issuance needs
the following. Nothing below exists yet.

## Data
- `ota_vouchers`: `id`, `platform` (`klook` | `getyourguide` | …), `code_hash` (unique per platform; never store the raw code),
  `route_id` (→ `pass_routes`), `external_booking_ref`, `ota_price_satang` (what the OTA pays or the guest paid there),
  `status` (`unused` | `claimed` | `void`), `claimed_order_id` (→ `pass_orders`), `claimed_at`, `imported_at`.
  RLS on; no anon access.
- How codes get in: admin import (CSV from the OTA), or the OTA's redemption API if they offer one.
- `pass_orders` already carries `partner_id` / `ref_code` / `partner_commission_bp`: the claim sets the OTA partner (20 %).

## Calls
- `pass_voucher_claim(p_platform text, p_code text, p_email text, p_route_slug text default null)` (anon, rate-limited per IP and per email)
  → `{ ok: true }` or `{ error: 'invalid' | 'already_used' | 'wrong_route' | 'void' | 'too_many' }`. The response must not reveal whether an email has orders.
  On success it creates a **paid** `pass_orders` row (amount = `ota_price_satang`, `partner_id` = the OTA, `ref_code`, `buyer_email`, `valid_from`, `expires_at`),
  marks the voucher `claimed` atomically, and sends the wallet link by email (same token sealing and mail path as `stripe-webhook`).
  The link is **emailed, not returned**, so a guessed code can't hand a wallet to whoever typed it.
- Admin: `admin_ota_import(...)`, `admin_ota_list(...)`, `admin_ota_void(...)`; a manual-issue RPC for cases the import can't cover (audited).
- Settlement: OTA payouts need to show in the payout run (the money comes from the OTA, not Stripe): `payout_lines` should not wait for a Stripe payment.

## Web changes once it exists
Replace the mail composer in `src/views/pass/VoucherPage.tsx` with the RPC call and map the error codes (strings under `ota.*`, th/en/zh), then
turn `NEXT_PUBLIC_OTA_HANDOFF` on.

## Open questions
- Which OTA gives a verifiable code, and in what format? Is it single-use per guest, or per booking with a headcount?
- Validity: does the 30-day pass window start at claim or at the booked date?
- Refunds and cancellations happen at the OTA: how do we learn of them, and what happens to a claimed pass?
- Tax/receipt: who issues the receipt for an OTA sale?
