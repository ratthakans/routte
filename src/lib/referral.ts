// ROUTTE Passport — Phase 2 referrals.
import { supabase } from '@/integrations/supabase/client';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);

const REF_KEY = 'routte_ref';

export interface Referral { code: string; count: number }

export async function getMyReferral(): Promise<Referral | null> {
  const { data, error } = await rpc('my_referral');
  if (error || !data?.ok) return null;
  return { code: data.code as string, count: data.count as number };
}

/** Capture a ?ref= code (first-touch) so we can record it after signup. */
export function captureRef(search: string) {
  try {
    const ref = new URLSearchParams(search).get('ref');
    if (ref && !localStorage.getItem(REF_KEY)) localStorage.setItem(REF_KEY, ref.trim());
  } catch { /* ignore */ }
}

/** The referral code captured from the URL, if any (for waitlist/attribution). */
export function getStoredRef(): string | null {
  try { return localStorage.getItem(REF_KEY); } catch { return null; }
}

/** After a successful signup, link the new member to their referrer (once). */
export async function redeemStoredRef(): Promise<void> {
  let code: string | null = null;
  try { code = localStorage.getItem(REF_KEY); } catch { /* ignore */ }
  if (!code) return;
  await rpc('record_referral', { p_code: code }).catch(() => {});
  try { localStorage.removeItem(REF_KEY); } catch { /* ignore */ }
}

export function referralUrl(code: string): string {
  return `https://app.routte.to/?ref=${encodeURIComponent(code)}`;
}
