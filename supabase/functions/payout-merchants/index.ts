// End-of-day settlement: for every venue with un-paid-out succeeded charges
// AND an onboarded (payouts_enabled) Stripe account, transfer the net amount
// (gross − commission) from ROUTTE's balance to the venue's connected
// account in one batch. Venues not yet payout-enabled simply accumulate —
// nothing is lost, they settle on the first run after onboarding completes.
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

    // Pending charges grouped per venue, only venues ready to receive money.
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

      const times = list.map((c) => c.created_at).sort();
      const { data: payout, error: insErr } = await admin.from('merchant_payouts').insert({
        poi_id: poiId, period_start: times[0], period_end: times[times.length - 1],
        gross_amount: gross, commission_amount: commission, net_amount: net, status: 'pending',
      }).select('id').single();
      if (insErr || !payout) {
        results.push({ poi_id: poiId, error: insErr?.message || 'insert_failed' });
        continue;
      }

      // Idempotency-key = payout row id: a retried HTTP call can't double-pay.
      const tf = new URLSearchParams();
      tf.set('amount', String(Math.round(net * 100))); // satang
      tf.set('currency', 'thb');
      tf.set('destination', acct.stripe_account_id);
      tf.set('metadata[payout_id]', payout.id);
      tf.set('metadata[poi_id]', poiId);
      const tr = await fetch('https://api.stripe.com/v1/transfers', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Idempotency-Key': `payout_${payout.id}`,
        },
        body: tf.toString(),
      });
      const transfer = await tr.json();

      if (tr.ok) {
        await admin.from('merchant_payouts')
          .update({ status: 'paid', stripe_transfer_id: transfer.id }).eq('id', payout.id);
        await admin.from('pos_charges')
          .update({ payout_id: payout.id }).in('id', list.map((c) => c.id));
        results.push({ poi_id: poiId, paid: true, charge_count: list.length, net_amount: net, transfer_id: transfer.id });
      } else {
        await admin.from('merchant_payouts')
          .update({ status: 'failed', failure_reason: transfer?.error?.message || 'transfer_failed' }).eq('id', payout.id);
        results.push({ poi_id: poiId, error: transfer?.error?.message || 'transfer_failed' });
      }
    }

    return json({ ok: true, payouts: results });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
