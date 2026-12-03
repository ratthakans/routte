# Internal push secret — fix and rotation checklist (fix-plan-v9 0.1)

The secret lives in two places that must hold the same value:

| Where | Name | Who reads it |
|---|---|---|
| Edge function secrets | `PUSH_SECRET` | `send-push`, `push-nudges`, `maintenance`, `reconcile-pos-charges`, `curate-city`, `generate-route` check it; `request-charge`, `refund-pos-charge`, `push-nudges` send it |
| Supabase Vault | `push_secret` | database functions and cron jobs send it |

No edge function needs a code change: `send-push` already compares the header
with `PUSH_SECRET` in constant time and rejects when it is unset
(`supabase/functions/_shared/auth.ts`).

## State on production (read-only check, 3 Dec 2026)

- No function in `public` and no cron job sends a literal secret header;
  `notify_redemption_confirmed`, `record_referral`, `maintenance-daily` and
  `payout-merchants-nightly` read the vault.
- Vault `push_secret` was last changed 17 Oct 2026 and has the format
  `rotate-internal-secrets.sh` generates, so it is not the committed value.
- The 2 Dec `maintenance` cron call returned 200, so the vault value and the
  function's `PUSH_SECRET` match.

**So the committed value is already dead; no urgent rotation is needed.** What
was missing is the repo: a database built from the migrations still got the
literal. `20261205100000_push_secret_from_vault.sql` fixes that.

## 1. Ship the fix (on the user's go)

- [ ] Merge the PR. Merging into `passport-phase1` makes Vercel redeploy.
- [ ] Apply the migration (never `supabase db push`): put
      `20261205100000_push_secret_from_vault.sql` in one transaction with
      `insert into supabase_migrations.schema_migrations (version, name) values ('20261205100000', 'push_secret_from_vault');`
      and run it with `supabase db query --linked -f <file>`.
- [ ] No function deploy.

## 2. Check

- [ ] Both columns are `false` for every row:

```sql
select proname as name,
       prosrc ~ $re$'x-(push|maint|payout)-secret'\s*,\s*'$re$ as sends_literal,
       false as missing_vault
  from pg_proc where pronamespace = 'public'::regnamespace and prosrc ~ 'x-(push|maint|payout)-secret'
union all
select jobname,
       command ~ $re$'x-(push|maint|payout)-secret'\s*,\s*'$re$,
       command !~ 'vault\.decrypted_secrets'
  from cron.job where command ~ 'x-(push|maint|payout)-secret';
```

- [ ] The vault value is accepted by `send-push` (a user id with no devices, so
      nothing is delivered; the secret is never shown):

```sql
select net.http_post(
  url := 'https://hykhcatdsydtdhtgwrrb.supabase.co/functions/v1/send-push',
  headers := jsonb_build_object('Content-Type','application/json',
    'x-push-secret', (select decrypted_secret from vault.decrypted_secrets where trim(name) = 'push_secret' limit 1)),
  body := '{"user_id":"00000000-0000-0000-0000-000000000000"}'::jsonb
) as request_id;
```

  A few seconds later, with that id: `select status_code, content from net._http_response where id = <request_id>;`
  → `200`, `{"sent":0}`. `403` means the two stores differ: do step 3.

## 3. Rotate (optional now; required after any leak)

- [ ] Pick a quiet time, away from 00:00 and 03:30 Bangkok (the payout and
      maintenance crons).
- [ ] From a checkout with a logged-in, linked Supabase CLI:

```bash
scripts/rotate-internal-secrets.sh
```

  It generates new values without printing them and sets `PUSH_SECRET` and
  `PAYOUT_SECRET` in the function secrets, then in the vault. **Both** secrets
  rotate. Between the two writes internal calls get 403, and a push sent then
  is lost (no retry).
- [ ] If it stops after "function secrets", run it again until it prints
      `done`; the two stores do not match until then.
- [ ] It only *updates* vault `push_secret`. On a new project create that entry
      first (Dashboard → Vault).
- [ ] Repeat the `send-push` check in step 2.

## Left as is

The old value remains in earlier migration files and in git history. Once it
no longer authenticates anywhere that is harmless, so history is not rewritten.
Any other environment that was ever given the old value (a preview branch, a
local `.env`) needs its own new one.
