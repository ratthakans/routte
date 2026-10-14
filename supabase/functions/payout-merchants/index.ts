// Nightly settlement: confirm-charge takes the member's payment into Routte's
// platform balance; each pos_charges row records what the venue is owed
// (net_amount = bill − Routte's 10%). This sweeps every succeeded, unpaid
// charge per venue into one merchant_payouts row and one Stripe Transfer to
// the venue's connected account, stamping payout_id so a charge is settled
// once and can no longer be refunded from the merchant app. Venues without a
// connected account yet are skipped and keep accruing.
//
// Callers: pg_cron nightly (x-payout-secret) or an admin from the dashboard
// (their JWT, user_roles admin). {dry_run:true} previews without moving money.
// Config: STRIPE_SECRET_KEY, PAYOUT_SECRET (its own secret: the one that moves
// money is not shared with push/maintenance). Until PAYOUT_SECRET is set the
// old shared PUSH_SECRET in x-maint-secret is still accepted, with a warning,
// so the nightly run doesn't stop the day this ships.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { hasSecret, isAdmin } from '../_shared/auth.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const secret = Deno.env.get('STRIPE_SECRET_KEY');
    if (!secret) return json({ configured: false });
    const url = Deno.env.get('SUPABASE_URL')!;
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Auth: internal secret (cron) OR an admin user (dashboard button).
    let authorized = false;
    if (Deno.env.get('PAYOUT_SECRET')) {
      authorized = hasSecret(req, 'x-payout-secret', 'PAYOUT_SECRET');
    } else if (hasSecret(req, 'x-maint-secret', 'PUSH_SECRET')) {
      console.warn('payout-merchants: authorized with the shared PUSH_SECRET — set PAYOUT_SECRET (env + vault payout_secret) to retire it');
      authorized = true;
    }
    if (!authorized) {
      const authHeader = req.headers.get('Authorization');
      if (authHeader) {
        const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
          global: { headers: { Authorization: authHeader } },
        });
        const { data: { user } } = await userClient.auth.getUser();
        if (user) {
          authorized = await isAdmin(admin, user.id);
        }
      }
    }
    if (!authorized) return json({ error: 'forbidden' }, 403);

    const { dry_run } = await req.json().catch(() => ({} as Record<string, unknown>));

    // Un-settled charges grouped per venue — these succeeded into the ØRIONS
    // platform balance (charge-to-platform model); here we Transfer each venue's
    // net share FROM ØRIONS TO the venue's connected account, on ØRIONS's cycle.
    const { data: charges } = await admin.from('pos_charges')
      .select('id, poi_id, amount, commission_amount, net_amount, created_at')
      // Refunded / disputed rows have left 'succeeded'; a partial refund
      // stays succeeded but is flagged and waits for a person.
      .eq('status', 'succeeded').is('payout_id', null).eq('needs_review', false);
    const byPoi = new Map<string, NonNullable<typeof charges>>();
    (charges || []).forEach((c) => {
      const list = byPoi.get(c.poi_id) || [];
      list.push(c);
      byPoi.set(c.poi_id, list);
    });
    if (byPoi.size === 0) return json({ ok: true, payouts: [], message: 'nothing pending' });

    const { data: accounts } = await admin.from('merchant_stripe_accounts')
      .select('poi_id, stripe_account_id, payouts_enabled')
      .in('poi_id', [...byPoi.keys()]);
    const acctByPoi = new Map((accounts || []).map((a) => [a.poi_id, a]));

    const results: unknown[] = [];
    for (const [poiId, list] of byPoi) {
      const gross = Math.round(list.reduce((s, c) => s + Number(c.amount), 0) * 100) / 100;
      const commission = Math.round(list.reduce((s, c) => s + Number(c.commission_amount), 0) * 100) / 100;
      const net = Math.round(list.reduce((s, c) => s + Number(c.net_amount), 0) * 100) / 100;
      const acct = acctByPoi.get(poiId);

      // The venue must have a connected account to Transfer to. No account yet →
      // the venue is still owed (tracked in pos_charges), we just can't settle via
      // Stripe until they onboard Connect; leave the charges for a later run.
      if (!acct?.stripe_account_id) {
        results.push({ poi_id: poiId, skipped: 'no_connected_account', charge_count: list.length, net_amount: net });
        continue;
      }
      if (dry_run) {
        results.push({ poi_id: poiId, dry_run: true, charge_count: list.length, gross_amount: gross, net_amount: net });
        continue;
      }

      const times = list.map((c) => c.created_at).sort();
      const { data: payout, error: insErr } = await admin.from('merchant_payouts').insert({
        poi_id: poiId, period_start: times[0], period_end: times[times.length - 1],
        gross_amount: gross, commission_amount: commission, net_amount: net, status: 'pending',
      }).select('id').single();
      if (insErr || !payout) {
        console.error('payout-merchants: payout insert failed', poiId, insErr?.message);
        results.push({ poi_id: poiId, error: 'insert_failed' });
        continue;
      }

      // Atomically claim the un-swept charges for THIS payout. If a parallel run
      // (cron + admin button, or two admins) already claimed them, our UPDATE
      // matches 0 rows — we delete our empty payout and skip. This is what stops
      // one batch of charges being paid to the bank twice.
      const { data: claimed } = await admin.from('pos_charges')
        .update({ payout_id: payout.id })
        .eq('poi_id', poiId).eq('status', 'succeeded').is('payout_id', null).eq('needs_review', false)
        .select('id, amount, commission_amount, net_amount');
      if (!claimed || claimed.length === 0) {
        await admin.from('merchant_payouts').delete().eq('id', payout.id);
        results.push({ poi_id: poiId, skipped: 'already_claimed' });
        continue;
      }
      // Pay exactly what we actually claimed (a parallel run may have taken part).
      const cGross = Math.round(claimed.reduce((s, c) => s + Number(c.amount), 0) * 100) / 100;
      const cCommission = Math.round(claimed.reduce((s, c) => s + Number(c.commission_amount), 0) * 100) / 100;
      const cNet = Math.round(claimed.reduce((s, c) => s + Number(c.net_amount), 0) * 100) / 100;
      const cNetSatang = Math.round(cNet * 100);
      if (cGross !== gross || cNet !== net) {
        await admin.from('merchant_payouts')
          .update({ gross_amount: cGross, commission_amount: cCommission, net_amount: cNet }).eq('id', payout.id);
      }

      // Transfer FROM the ØRIONS platform balance TO the venue's connected account
      // (no Stripe-Account header — this is a platform-side transfer). The venue's
      // own payout schedule then moves it from their Stripe balance to their bank.
      const pf = new URLSearchParams();
      pf.set('amount', String(cNetSatang));
      pf.set('currency', 'thb');
      pf.set('destination', acct.stripe_account_id);
      pf.set('metadata[payout_id]', payout.id);
      pf.set('metadata[poi_id]', poiId);
      let pr: Response;
      let payoutObj: any;
      try {
        pr = await fetch('https://api.stripe.com/v1/transfers', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${secret}`,
            'Content-Type': 'application/x-www-form-urlencoded',
            'Idempotency-Key': `payout_${payout.id}`,
          },
          body: pf.toString(),
          signal: AbortSignal.timeout(20000),
        });
        payoutObj = await pr.json();
      } catch (e) {
        // We don't know whether Stripe made the transfer. Releasing the claim
        // could pay the venue twice next run, so the charges stay with this
        // payout and it is flagged for a person to check in Stripe (search the
        // transfer by metadata payout_id). The run carries on with other venues.
        await admin.from('merchant_payouts')
          .update({ failure_reason: `unknown outcome — check Stripe for payout_id ${payout.id}: ${(e as Error).message}`.slice(0, 300) })
          .eq('id', payout.id);
        results.push({ poi_id: poiId, error: 'transfer_outcome_unknown', payout_id: payout.id });
        continue;
      }

      if (pr.ok) {
        await admin.from('merchant_payouts')
          .update({ status: 'paid', stripe_transfer_id: payoutObj.id }).eq('id', payout.id);
        results.push({ poi_id: poiId, paid: true, charge_count: claimed.length, net_amount: cNet, transferred_amount: cNet, transfer_id: payoutObj.id });
      } else {
        // Transfer failed — release the claim so these charges settle again next run.
        await admin.from('pos_charges').update({ payout_id: null }).in('id', claimed.map((c) => c.id));
        await admin.from('merchant_payouts')
          .update({ status: 'failed', failure_reason: payoutObj?.error?.message || 'transfer_failed' }).eq('id', payout.id);
        console.error('payout-merchants: transfer failed', poiId, payoutObj?.error?.message);
        results.push({ poi_id: poiId, error: 'transfer_failed' });
      }
    }

    return json({ ok: true, payouts: results });
  } catch (e) {
    console.error('payout-merchants failed', String((e as Error)?.message ?? e).slice(0, 300));
    return json({ error: 'server_error' }, 500);
  }
});
