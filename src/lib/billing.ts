// ROUTTE Passport — Phase 3 billing client.
// Web → Stripe Checkout (create-checkout edge function).
// Native (iOS/Android) → in-app purchase via RevenueCat (wired later; stores
// require IAP for digital goods, so Stripe web checkout can't be used there).
import { supabase } from '@/integrations/supabase/client';
import { Capacitor } from '@capacitor/core';

export type PaidTier = 'nomad' | 'vip';
export type BillingPlan = 'monthly' | 'annual' | 'trip';

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

export interface CheckoutResult { url?: string; configured: boolean; error?: string }

export async function createCheckout(tier: PaidTier, plan: BillingPlan = 'monthly'): Promise<CheckoutResult> {
  const { data, error } = await supabase.functions.invoke('create-checkout', { body: { tier, plan } });
  if (error) return { configured: false, error: error.message };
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

// Trip Pass — one-time purchase granting Routter perks for a short window.
export const TRIP_PASS = { days: 14, price: '฿199', tier: 'nomad' as PaidTier };

export async function buyTripPass(): Promise<CheckoutResult> {
  return createCheckout('nomad', 'trip');
}

export const TIER_FEATURES: Record<'free' | PaidTier, string[]> = {
  free: [
    '3 AI story routes / month',
    'Passport that tracks what you save',
    'Join communities & meetups',
  ],
  nomad: [
    'Unlimited AI story routes',
    'Every partner perk (scan to save)',
    'City guides + AI concierge',
    'Meetups & community perks',
  ],
  vip: [
    'Everything in Routter',
    'Bigger, exclusive partner perks',
    'Priority concierge + booking help',
    'Founder badge · early access',
  ],
};

// Display prices per plan (THB). Annual = ~2 months free vs monthly.
export const PLAN_PRICE: Record<PaidTier, { monthly: string; annual: string; annualNote: string }> = {
  nomad: { monthly: '฿249/mo', annual: '฿2,490/yr', annualNote: '2 months free' },
  vip: { monthly: '฿690/mo', annual: '฿6,900/yr', annualNote: '2 months free' },
};
