// ROUTTE Passport — client data layer (Phase 1 / W2).
// The passport tables + RPCs land in migration 20260705000000_passport_phase1.sql,
// which isn't in the generated Supabase types yet, so we go through thin `as any`
// casts here (same approach as AdminAnalytics). One place to retype once the
// schema is regenerated.
import { supabase } from '@/integrations/supabase/client';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
const from = supabase.from.bind(supabase) as typeof supabase.from;

export type Tier = 'free' | 'pro';

export const TIER_META: Record<Tier, { name: string; icon: string; blurb: string; price?: string }> = {
  free: { name: 'Routte', icon: '🟢', blurb: 'Start here' },
  pro: { name: 'Routte Pro', icon: '🟠', blurb: 'Everything, uncounted', price: '฿249/month' },
};

export interface Badge { id: string; name: string; icon: string; source: string; design?: Record<string, unknown> | null }

export interface Stamp {
  id: string;
  value_desc: string | null;
  amount: number | null;
  status: string;
  created_at: string;
  venue: string;
  city: string | null;
}

export interface TokenResult { token: string; expiresAt: number }

/** Best-effort savings estimate from a redemption's text value + recorded bill. */
export function estimateSaved(valueDesc: string | null, amount: number | null): number {
  if (!amount || amount <= 0) return 0;
  const pct = valueDesc?.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pct) return Math.round(amount * (parseFloat(pct[1]) / 100));
  // freebie: the recorded amount is taken as the value of the free item
  if (valueDesc && /free/i.test(valueDesc)) return Math.round(amount);
  return 0;
}

export async function getTier(userId: string): Promise<Tier> {
  return (await getTierInfo(userId)).tier;
}

export interface MemberPerk {
  poiId: string; poiName: string; city: string | null;
  lat: number | null; lng: number | null; placeId: string | null;
  category: string | null; dealId: string; title: string | null; valueDesc: string;
}

/** Published deals the signed-in member is eligible for (perk discovery). */
export async function getMemberPerks(city?: string): Promise<MemberPerk[]> {
  const { data, error } = await rpc('member_perks', { p_city: city ?? null });
  if (error) return [];
  return ((data as any[]) || []).map((r) => ({
    poiId: r.poi_id, poiName: r.poi_name, city: r.city,
    lat: r.lat, lng: r.lng, placeId: r.place_id, category: r.category,
    dealId: r.deal_id, title: r.title, valueDesc: r.value_desc,
  }));
}

export interface TierInfo { tier: Tier; expiresAt: number | null }

/** Tier plus the expiry timestamp (ms) — used to surface Trip Pass countdowns. */
export async function getTierInfo(userId: string): Promise<TierInfo> {
  const { data } = await from('user_subscriptions')
    .select('tier,status,expires_at').eq('user_id', userId).maybeSingle();
  const expiresAt = data?.expires_at ? new Date(data.expires_at).getTime() : null;
  const live = !expiresAt || expiresAt > Date.now();
  if (data?.status === 'active' && live && data.tier === 'pro') {
    return { tier: data.tier, expiresAt };
  }
  return { tier: 'free', expiresAt: null };
}

export async function getBadges(userId: string, tier: Tier): Promise<Badge[]> {
  const out: Badge[] = [];
  const [{ data: tierB }, { data: ub }] = await Promise.all([
    from('badges').select('id,name,icon,source,design').eq('source', 'tier').eq('tier', tier).maybeSingle(),
    from('user_badges').select('expires_at, badges(id,name,icon,source,design,status)').eq('user_id', userId),
  ]);
  if (tierB) out.push(tierB as Badge);
  (ub || []).forEach((r: any) => {
    // Retired badges (the old communities and tiers) stay on record but are
    // no longer shown.
    if (r.badges && r.badges.status !== 'retired' && (!r.expires_at || new Date(r.expires_at) > new Date())) {
      const { status: _status, ...badge } = r.badges;
      out.push(badge);
    }
  });
  return out;
}

export async function getStamps(userId: string): Promise<{ stamps: Stamp[]; savedTotal: number; count: number }> {
  const { data } = await from('redemptions')
    .select('id,value_desc,amount,status,created_at,pois(name,city)')
    .eq('user_id', userId)
    .in('status', ['confirmed', 'verified'])
    .order('created_at', { ascending: false })
    .limit(50);

  const rows = (data || []) as any[];
  const stamps: Stamp[] = rows.map((r) => ({
    id: r.id,
    value_desc: r.value_desc,
    amount: r.amount,
    status: r.status,
    created_at: r.created_at,
    venue: r.pois?.name ?? 'A venue',
    city: r.pois?.city ?? null,
  }));
  const savedTotal = rows
    .filter((r) => r.status === 'confirmed')
    .reduce((s, r) => s + estimateSaved(r.value_desc, r.amount), 0);

  return { stamps, savedTotal, count: stamps.length };
}

export async function issueToken(): Promise<TokenResult | { error: string }> {
  const { data, error } = await rpc('issue_redemption_token');
  if (error) return { error: error.message };
  if (!data?.ok) return { error: data?.reason || 'failed' };
  return { token: data.token as string, expiresAt: new Date(data.expires_at).getTime() };
}
