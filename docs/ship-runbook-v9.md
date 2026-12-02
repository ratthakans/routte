# Ship runbook — Phase 0 + Phase 1 (direction v9)

Everything below is prepared and checked; nothing here has run on production
except the cron change in step 2.1 (applied 3 Dec with approval). Run it top to
bottom when the user says go. Merging into `passport-phase1` makes Vercel deploy
routte.to, admin and merchant web, so **step 1 is itself a deploy**.

Pre-checked on a local branch that merges every PR below in this order
(`pm-integration`): no conflicts; `tsc` clean; vitest 182/182 on Node 20;
`build`, `build:admin`, `build:merchant` pass; `deno check` passes on all 31
edge functions. With drafts #20–#22 on top: vitest 188/188 and all builds pass.
All migrations (with #37) replay on a fresh local Supabase, and the Route Pass
smoke test passes there.

## 0. Before you start (needs the user)
- [ ] Company legal name, tax ID, registration line, support email (pass trust
      block, Terms, legal pages; placeholders are marked `TODO` in #22).
- [ ] Pass validity (default **30 days**) and refund policy (unused stops?).
- [ ] Supabase function secrets: `PASS_TOKEN_KEY` (32+ random chars, keep it —
      losing it breaks emailing links for unpaid-then-paid orders), `SITE_URL=https://routte.to`.
- [ ] Stripe webhook endpoint: add `checkout.session.async_payment_succeeded`,
      `checkout.session.async_payment_failed`, `checkout.session.expired`
      (PromptPay needs them). Enable PromptPay on the Stripe account if wanted.
- [ ] Resend: verified sending domain and `RESEND_FROM` (wallet-link email).

## 1. Merge order (each needs green CI at merge time)
| # | PR | What | Notes |
|---|---|---|---|
| 1 | #25 | Phase 0 backend | migration in step 2 |
| 2 | #23 | Merchant double-tap guard | |
| 3 | #24 | Admin archive + typed gate | |
| 4 | #26 | Member lint-hidden bugs | |
| 5 | #27 | Website: launch cancelled, no false promises | |
| 6 | #19 | Docs: direction, fix plan | |
| 7 | #32 | `src/shared` extraction | |
| 8 | #33 | Route Pass backend + shared modules + UI rules | migration + functions in step 2 |
| 9 | #34 | Admin Phase 1 shell | |
| 10 | #35 | Website prerender / language URLs | check Vercel build command picked up `vite.web.config.ts` |
| 11 | #36 | Merchant Phase 1 basics | |
| 12 | #37 | Migrations replay on a fresh DB | no prod effect |
| 13 | #20, #21, #22 | Route Pass screens | only once out of draft |
Docs-only drafts #28–#31 (UX reviews) can merge any time.

## 2. Backend (Supabase, project `hykhcatdsydtdhtgwrrb`)
2.1 ✅ `20261203090000_phase0_quiet_cron.sql` — already applied (3 Dec).
2.2 Apply in order, each in a transaction with its `schema_migrations` row:
   1. `20261202090000_admin_launch_controls.sql` (from #15, merged earlier, not yet applied)
   2. `20261203100000_phase0_safety.sql`
   3. `20261204090000_route_pass_v2.sql`
   then `notify pgrst, 'reload schema';`
2.3 Deploy functions: `generate-route`, `swap-stop`, `recompute-route`,
    `discover-pois` (server launch gate, #15), `stripe-webhook`,
    `payout-merchants`, `pass-checkout`, `pass-refund`.
2.4 Regenerate `src/integrations/supabase/types.ts` and commit.

## 3. Smoke checks after deploy
- routte.to `/`, `/th`, `/en`, `/launch`, `/launch?t=bad` (no crash), `/privacy`, a 404 returns 404.
- Admin: Launch controls loads (`admin_get_launch`), Today loads, archive a test venue and unarchive.
- Member gate: an anonymous `member_access()` returns `open:false`; `generate-route` as a non-listed user returns 403 `not_open`.
- Pass, with a `draft`→`live` test route in Stripe **test mode**: buy → webhook marks paid → email arrives → wallet opens → redeem code → confirm → merchant Today shows it → refund via admin → order `refunded`.
- `select jobname from cron.job` → maintenance-daily, cleanup-web-vitals-daily, payout-merchants-nightly, pass-housekeeping.

## 4. Rollback
- Web/admin/merchant: Vercel "Promote" the previous deployment.
- Functions: redeploy the previous commit's function.
- Migrations are additive (new tables/columns/functions); the FK change in
  `phase0_safety` can be reverted per constraint if needed. No data is dropped.
