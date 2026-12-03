// Admin refunds a Route Pass order (full or partial) with a required reason.
// POST { order_id, amount_satang?, reason } — admin JWT only. Stripe's
// charge.refunded webhook also updates the order; this writes it at once and
// records the action in admin_actions.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { fail, json, preflight } from '../_shared/http.ts';
import { isAdmin, requireUser } from '../_shared/auth.ts';
import { refund } from '../_shared/payments.ts';

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== 'POST') return fail('method_not_allowed', 405);
  try {
    const auth = await requireUser(req);
    if (auth.response) return auth.response;
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    if (!(await isAdmin(admin, auth.userId))) return fail('forbidden', 403);

    const body = await req.json().catch(() => ({}));
    const orderId = String(body.order_id ?? '');
    const reason = String(body.reason ?? '').trim();
    if (!orderId) return fail('missing_order');
    if (reason.length < 3) return fail('reason_required');

    const { data: o } = await admin.from('pass_orders')
      .select('id, status, amount_satang, refunded_satang, stripe_payment_intent_id').eq('id', orderId).maybeSingle();
    if (!o) return fail('not_found', 404);
    if (o.status !== 'paid' || !o.stripe_payment_intent_id) return fail('not_refundable', 409);

    const left = Number(o.amount_satang) - Number(o.refunded_satang);
    const amount = body.amount_satang == null ? left : Math.floor(Number(body.amount_satang));
    if (!Number.isFinite(amount) || amount <= 0 || amount > left) return fail('bad_amount');

    const r = await refund(o.stripe_payment_intent_id, amount, `pass-refund-${o.id}-${Number(o.refunded_satang) + amount}`);
    const refunded = Number(o.refunded_satang) + amount;
    await admin.from('pass_orders').update({
      refunded_satang: refunded,
      ...(refunded >= Number(o.amount_satang) ? { status: 'refunded' } : {}),
    }).eq('id', o.id);
    // Commission follows the refund: shrink the partner's share and fix or claw back the payout line.
    const { error: cbErr } = await admin.rpc('_pass_apply_refund_clawback', { p_order_id: o.id });
    if (cbErr) console.error('pass-refund: clawback failed', o.id, cbErr.message);
    await admin.from('admin_actions').insert({
      actor: auth.userId, action: 'order.refund', target_kind: 'pass_order', target_id: o.id,
      detail: { amount_satang: amount, reason, stripe_refund_id: r?.id ?? null },
    });
    return json({ ok: true, refunded_satang: refunded, full: refunded >= Number(o.amount_satang) });
  } catch (e) {
    console.error('pass-refund failed', String((e as Error)?.message ?? e).slice(0, 300));
    return fail('server_error', 500);
  }
});
