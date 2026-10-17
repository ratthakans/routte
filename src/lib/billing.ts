// ROUTTE Passport — Phase 3 billing client.
// Web → Stripe Checkout (create-checkout edge function).
// Native (iOS/Android) → in-app purchase via RevenueCat (wired later; stores
// require IAP for digital goods, so Stripe web checkout can't be used there).
import { supabase } from '@/integrations/supabase/client';
import { Capacitor } from '@capacitor/core';

export type PaidTier = 'pro';
export type BillingPlan = 'monthly' | 'annual' | 'trip';

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

export interface CheckoutResult { url?: string; configured: boolean; error?: string }

export async function createCheckout(tier: PaidTier, plan: BillingPlan = 'monthly'): Promise<CheckoutResult> {
  const { data, error } = await supabase.functions.invoke('create-checkout', { body: { tier, plan } });
  // A failed call is a failed checkout, not "payments aren't set up" — only the
  // function itself says configured:false.
  if (error) return { configured: true, error: error.message };
  return data as CheckoutResult;
}

// Member's decision on a pending scan-to-pay charge. confirm → the venue's
// direct charge runs; decline → nothing moves.
export async function respondToCharge(chargeId: string, decline = false): Promise<{ ok: boolean; error?: string; message?: string }> {
  const { data, error } = await supabase.functions.invoke('confirm-charge', {
    body: { charge_id: chargeId, action: decline ? 'decline' : 'confirm' },
  });
  if (error) {
    try {
      const body = await (error as any).context?.json?.();
      if (body) return { ok: false, error: body.error, message: body.message || body.error };
    } catch { /* fall through */ }
    return { ok: false, error: error.message, message: error.message };
  }
  return data as { ok: boolean };
}

// Card-on-file for scan-to-pay: opens a Stripe Checkout in *setup* mode (no
// charge) — the stripe-webhook stores the card back onto the profile.
export async function createCardSetupSession(): Promise<CheckoutResult> {
  const { data, error } = await supabase.functions.invoke('create-card-setup-session', { body: {} });
  if (error) return { configured: false, error: error.message };
  return data as CheckoutResult;
}

// Trip Pass — one-time purchase granting Pro for a short window.
export const TRIP_PASS = { days: 14, price: '฿199', tier: 'pro' as PaidTier };

export async function buyTripPass(): Promise<CheckoutResult> {
  return createCheckout('pro', 'trip');
}

// Two tiers, and the line between them is a single question: is the app
// rationing you? Free counts your routes and shows you perks you cannot take.
// Pro stops counting and hands them over. Every line below is written to sit on
// one side of that line, so nobody has to compare feature lists to decide.
//
// These are i18n keys under `upgrade.features`, not copy: the plan screen used
// to print these English strings verbatim, so a Thai member read the one
// screen that asks for money in the wrong language.
export const TIER_FEATURES: Record<'free' | PaidTier, string[]> = {
  free: [
    'upgrade.features.free1',
    'upgrade.features.free2',
    'upgrade.features.free3',
  ],
  pro: [
    'upgrade.features.pro1',
    'upgrade.features.pro5',
    'upgrade.features.pro2',
    'upgrade.features.pro3',
    'upgrade.features.pro4',
  ],
};

// Display prices (THB). Annual = 2 months free against monthly.
export const PLAN_PRICE: Record<PaidTier, { monthly: string; annual: string; annualNote: string }> = {
  pro: { monthly: '฿249/month', annual: '฿2,490/yr', annualNote: '2 months free' },
};
