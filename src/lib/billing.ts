// ROUTTE Passport — Phase 3 billing client.
// Web → Stripe Checkout (create-checkout edge function).
// Native (iOS/Android) → in-app purchase via RevenueCat (wired later; stores
// require IAP for digital goods, so Stripe web checkout can't be used there).
import { supabase } from '@/integrations/supabase/client';
import { Capacitor } from '@capacitor/core';

export type PaidTier = 'nomad' | 'vip';

export function isNative(): boolean {
  return Capacitor.isNativePlatform();
}

export interface CheckoutResult { url?: string; configured: boolean; error?: string }

export async function createCheckout(tier: PaidTier): Promise<CheckoutResult> {
  const { data, error } = await supabase.functions.invoke('create-checkout', { body: { tier } });
  if (error) return { configured: false, error: error.message };
  return data as CheckoutResult;
}

export const TIER_FEATURES: Record<'free' | PaidTier, string[]> = {
  free: [
    '3 AI story routes / month',
    'City passport stamps',
    'Join communities & meetups',
  ],
  nomad: [
    'Unlimited AI routes + Base Mode',
    'Full work-spot layer',
    'Every partner perk (scan to save)',
    'Unlimited concierge · offline guides',
  ],
  vip: [
    'Everything in Routte Pro',
    'Bigger, exclusive partner perks',
    'Priority concierge + booking help',
    'Founder badge · early access',
  ],
};
