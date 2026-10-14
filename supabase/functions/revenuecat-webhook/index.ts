// RevenueCat webhook → keeps user_subscriptions in sync with Apple billing.
// verify_jwt=false (RevenueCat calls it directly); we check the shared secret
// it sends in Authorization instead. Idempotent via billing_events.
// Config: REVENUECAT_WEBHOOK_SECRET
//
// This is the only thing that may grant a paid tier from an Apple purchase.
// The app asks RevenueCat what it owns purely to decide what to draw; the
// entitlement that gates features is the row written here, in the same table
// and columns the Stripe webhook writes, so a member who paid on the web and a
// member who paid through the App Store are indistinguishable downstream.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { safeEqual } from '../_shared/auth.ts';

const VALID_TIERS = ['pro'];

/**
 * RevenueCat entitlement identifier → our tier.
 *
 * Loose on purpose, and kept in step with PRO_ENTITLEMENT in src/lib/iap.ts.
 * The identifier is typed into a dashboard by hand; if this fails to match, the
 * customer is charged and granted nothing, with no error anywhere to find.
 */
const PRO_ENTITLEMENT = /^(routte[\s_-]*)?pro$/i;

function tierOf(entitlementIds: string[] | null | undefined): string | null {
  return (entitlementIds ?? []).some((id) => PRO_ENTITLEMENT.test(String(id).trim()))
    ? 'pro'
    : null;
}

// Events that mean "this person is entitled right now".
const GRANTS = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'UNCANCELLATION',
  'PRODUCT_CHANGE',
  'NON_RENEWING_PURCHASE',
  'TRANSFER',
  'SUBSCRIPTION_EXTENDED',
]);

// Events that mean "access ends now". CANCELLATION deliberately is not one of
// them: in RevenueCat it means auto-renew was switched off, and the member
// keeps what they paid for until the period runs out. Revoking on cancellation
// would take away time they already bought.
const REVOKES = new Set(['EXPIRATION']);

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });

  const secret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');
  if (!secret) return new Response('not configured', { status: 500 });
  // RevenueCat sends the value verbatim in Authorization.
  if (!safeEqual(req.headers.get('Authorization'), secret)) return new Response('unauthorized', { status: 401 });

  try {
    const body = await req.json();
    const event = body?.event ?? {};
    const type = String(event.type ?? '');
    const userId = event.app_user_id as string | undefined;
    const eventId = event.id as string | undefined;

    if (!eventId || !userId) return new Response('ok (ignored)', { status: 200 });

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // idempotency: skip if we've already processed this event id
    // Only a unique violation means "seen before"; any other error is a fault
    // RevenueCat should retry.
    const { error: dupErr } = await admin.from('billing_events')
      .insert({ provider: 'apple', event_id: eventId, type });
    if (dupErr?.code === '23505') return new Response('ok (dup)', { status: 200 });
    if (dupErr) throw new Error('billing_events: ' + dupErr.message);
    try {

    // A RevenueCat app_user_id is whatever the client passed to configure(),
    // so it is only trustworthy as a lookup key — confirm it is a real user
    // before writing a paid tier against it.
    const { data: authUser } = await admin.auth.admin.getUserById(userId);
    if (!authUser?.user) return new Response('ok (unknown user)', { status: 200 });

    if (REVOKES.has(type)) {
      // Expiry of the Apple subscription only ends Apple-granted Pro — never a
      // Stripe subscription, a referral pass or a Routte 100 invite that the
      // member holds now.
      const { data: current } = await admin.from('user_subscriptions')
        .select('provider,status,tier').eq('user_id', userId).maybeSingle();
      if (current && current.provider !== 'apple' && current.status === 'active' && current.tier !== 'free') {
        return new Response('ok (other provider)', { status: 200 });
      }
      await admin.from('user_subscriptions').upsert({
        user_id: userId,
        tier: 'free',
        status: 'inactive',
        provider: 'apple',
        provider_subscription_id: event.product_id ?? null,
        expires_at: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      return new Response('ok', { status: 200 });
    }

    if (!GRANTS.has(type)) return new Response('ok (no-op)', { status: 200 });

    const tier = tierOf(event.entitlement_ids);
    // Never grant off a malformed payload — same rule as the Stripe side.
    if (!tier || !VALID_TIERS.includes(tier)) return new Response('ok (no tier)', { status: 200 });

    // A Trip Pass is non-renewing, so it carries a real expiry; a subscription
    // sends the end of the current period and RENEWAL moves it forward.
    const expiresMs = Number(event.expiration_at_ms ?? 0);
    const expiresAt = expiresMs > 0 ? new Date(expiresMs).toISOString() : null;

    // A grant never shortens what the member already has. An active Pro row
    // with no expiry, or one running past this grant's expiry, stays exactly
    // as it is — expiry and provider both — so a 14-day pass can't cut short
    // a Stripe subscription, a Routte 100 invite or a referral. Only the pass
    // is held back: an Apple subscription purchase or RENEWAL always lands, or
    // a member who subscribes on top of a longer grant would be billed by
    // Apple while their row still pointed at the grant — and lose Pro when it
    // lapsed, with no Apple row to show them where to cancel. (Routte 100
    // grants are kept by the protect_granted_pro trigger either way.)
    {
      const { data: existing } = await admin.from('user_subscriptions')
        .select('tier,status,expires_at,provider').eq('user_id', userId).maybeSingle();
      const activePro = !!existing && existing.status === 'active' && VALID_TIERS.includes(existing.tier);
      const runsLonger = activePro && (!existing.expires_at
        || (expiresAt !== null && new Date(existing.expires_at).getTime() >= new Date(expiresAt).getTime()));
      if (runsLonger && type === 'NON_RENEWING_PURCHASE') return new Response('ok (kept longer grant)', { status: 200 });
    }

    await admin.from('user_subscriptions').upsert({
      user_id: userId,
      tier,
      status: 'active',
      provider: 'apple',
      provider_subscription_id: event.product_id ?? null,
      expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });

    return new Response('ok', { status: 200 });
    } catch (e) {
      // Forget the marker so RevenueCat's retry isn't taken for a duplicate.
      await admin.from('billing_events').delete().eq('provider', 'apple').eq('event_id', eventId);
      throw e;
    }
  } catch (e) {
    // A 500 makes RevenueCat retry, which is what we want for a transient fault.
    console.error('revenuecat-webhook failed', String((e as Error)?.message ?? e).slice(0, 300));
    return new Response('error', { status: 500 });
  }
});
