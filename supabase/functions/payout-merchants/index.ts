// Nightly bank sweep: Direct charges already routed each venue's net share
// into THEIR OWN Stripe balance at charge time (Routte owes nothing further
// internally — see charge-on-scan). What's still pending is the bank leg:
// connected accounts are created with a manual payout schedule, so this
// function triggers a Payout() FROM each venue's own Stripe balance TO their
// bank — on Routte's clock, not Stripe's default daily cadence.
//
// Callers: pg_cron nightly (x-maint-secret) or an admin from the dashboard
// (their JWT, has_role admin). {dry_run:true} previews without moving money.
// Config: STRIPE_SECRET_KEY, PUSH_SECRET (shared internal secret)
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';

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
    const maint = Deno.env.get('PUSH_SECRET') ?? '';
    let authorized = !!maint && req.headers.get('x-maint-secret') === maint;
    if (!authorized) {
      const authHeader = req.headers.get('Authorization');
      if (authHeader) {
        const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
          global: { headers: { Authorization: authHeader } },
        });
        const { data: { user } } = await userClient.auth.getUser();
        if (user) {
          const { data: role } = await admin.from('user_roles')
            .select('role').eq('user_id', user.id).eq('role', 'admin').maybeSingle();
          authorized = !!role;
        }
      }
    }
    if (!authorized) return json({ error: 'forbidden' }, 403);

    const { dry_run } = await req.json().catch(() => ({} as Record<string, unknown>));

    // Un-swept charges grouped per venue — these already succeeded on the
    // venue's OWN Stripe balance (Direct charge), we're only sweeping to bank.
    const { data: charges } = await admin.from('pos_charges')
      .select('id, poi_id, amount, commission_amount, net_amount, created_at')
      .eq('status', 'succeeded').is('payout_id', null);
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

    const stripeAcct = (path: string, acctHeader: string, method = 'GET', form?: URLSearchParams) =>
      fetch(`https://api.stripe.com/v1${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Stripe-Account': acctHeader,
        },
        body: form?.toString(),
      }).then(async (r) => ({ ok: r.ok, body: await r.json() }));

    const results: unknown[] = [];
    for (const [poiId, list] of byPoi) {
      const gross = Math.round(list.reduce((s, c) => s + Number(c.amount), 0) * 100) / 100;
      const commission = Math.round(list.reduce((s, c) => s + Number(c.commission_amount), 0) * 100) / 100;
      const net = Math.round(list.reduce((s, c) => s + Number(c.net_amount), 0) * 100) / 100;
      const acct = acctByPoi.get(poiId);

      if (!acct?.payouts_enabled) {
        results.push({ poi_id: poiId, skipped: 'payouts_not_enabled', charge_count: list.length, net_amount: net });
        continue;
      }
      if (dry_run) {
        results.push({ poi_id: poiId, dry_run: true, charge_count: list.length, gross_amount: gross, net_amount: net });
        continue;
      }

      // Sweep whatever's actually sitting available on their Stripe balance
      // (Direct charges may have landed seconds ago in test mode, but live
      // mode holds new charge funds briefly — pay out only what's payable).
      const bal = await stripeAcct('/balance', acct.stripe_account_id);
      const availableThb = (bal.body?.available || []).find((b: any) => b.currency === 'thb')?.amount ?? 0;
      // net is baht; the Stripe balance is satang. Only sweep when the settled
      // balance covers the FULL amount owed for this batch. Otherwise pay
      // nothing and leave every charge un-swept for the next run — never mark a
      // charge paid that this payout didn't actually cover (that would strand
      // the shortfall forever and underpay the venue).
      const netSatang = Math.round(net * 100);
      if (availableThb < netSatang) {
        results.push({ poi_id: poiId, skipped: 'funds_settling', charge_count: list.length, net_amount: net, available_amount: availableThb / 100 });
        continue;
      }

      const times = list.map((c) => c.created_at).sort();
      const { data: payout, error: insErr } = await admin.from('merchant_payouts').insert({
        poi_id: poiId, period_start: times[0], period_end: times[times.length - 1],
        gross_amount: gross, commission_amount: commission, net_amount: net, status: 'pending',
      }).select('id').single();
      if (insErr || !payout) {
        results.push({ poi_id: poiId, error: insErr?.message || 'insert_failed' });
        continue;
      }

      // Atomically claim the un-swept charges for THIS payout. If a parallel run
      // (cron + admin button, or two admins) already claimed them, our UPDATE
      // matches 0 rows — we delete our empty payout and skip. This is what stops
      // one batch of charges being paid to the bank twice.
      const { data: claimed } = await admin.from('pos_charges')
        .update({ payout_id: payout.id })
        .eq('poi_id', poiId).eq('status', 'succeeded').is('payout_id', null)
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

      const pf = new URLSearchParams();
      pf.set('amount', String(cNetSatang));
      pf.set('currency', 'thb');
      pf.set('metadata[payout_id]', payout.id);
      pf.set('metadata[poi_id]', poiId);
      const pr = await fetch('https://api.stripe.com/v1/payouts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Stripe-Account': acct.stripe_account_id,
          'Idempotency-Key': `payout_${payout.id}`,
        },
        body: pf.toString(),
      });
      const payoutObj = await pr.json();

      if (pr.ok) {
        await admin.from('merchant_payouts')
          .update({ status: 'paid', stripe_transfer_id: payoutObj.id }).eq('id', payout.id);
        results.push({ poi_id: poiId, paid: true, charge_count: claimed.length, net_amount: cNet, swept_amount: cNet, payout_id: payoutObj.id });
      } else {
        // Payout failed — release the claim so these charges are swept again next run.
        await admin.from('pos_charges').update({ payout_id: null }).in('id', claimed.map((c) => c.id));
        await admin.from('merchant_payouts')
          .update({ status: 'failed', failure_reason: payoutObj?.error?.message || 'payout_failed' }).eq('id', payout.id);
        results.push({ poi_id: poiId, error: payoutObj?.error?.message || 'payout_failed' });
      }
    }

    return json({ ok: true, payouts: results });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
