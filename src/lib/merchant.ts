// ROUTTE Merchant — client data layer (Phase 1 / W3).
// Talks to the Phase-1 RPCs (migration 20260705000000_passport_phase1.sql),
// not yet in the generated types, so we go through thin `as any` casts.
import { supabase } from '@/integrations/supabase/client';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
const from = (table: string) => (supabase.from as any)(table);

export interface Venue { id: string; name: string; city: string | null }

export interface Verdict {
  ok: boolean;
  reason?: string;
  redemption_id?: string;
  member_name?: string;
  tier?: string;
  value_desc?: string;
  badge_icons?: string[];
}

export interface DealRow {
  id: string;
  title: string | null;
  value_desc: string;
  overrides: { icon: string; value_desc: string }[];
}

export interface TodayRow {
  id: string;
  value_desc: string | null;
  amount: number | null;
  status: string;
  created_at: string;
}

/** Extract the token UUID from a scanned QR payload `routte:redeem:<uuid>`. */
export function parseToken(raw: string): string | null {
  const m = raw.trim().match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  return m ? m[1] : null;
}

export const REASON_TEXT: Record<string, string> = {
  expired_or_used: 'Code expired or already used — ask them to refresh it.',
  no_deal_for_badges: 'No perk applies to this member here.',
  limit_reached: "Already redeemed today's limit.",
  not_your_venue: "You're not signed in for this venue.",
  unauthenticated: 'Please sign in again.',
  not_found: 'That redemption was not found.',
  already_confirmed: 'Already confirmed.',
  expired: 'This redemption expired before it was confirmed.',
  rate_limited: 'Too many scans in a row — wait a moment and try again.',
};

export interface VenueStats { confirmed: number; total: number; saved: number; daily: { d: string; c: number }[] }

function savedFrom(valueDesc: string | null, amount: number | null): number {
  if (!amount || amount <= 0) return 0;
  const pct = valueDesc?.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pct) return Math.round(amount * (parseFloat(pct[1]) / 100));
  if (valueDesc && /free/i.test(valueDesc)) return Math.round(amount);
  return 0;
}

// ---------------------------------------------------------------------------
// Offline manual entry: when the network is down, staff honor the perk and we
// queue a manual_entry (idempotent via client_key) to sync when back online.
// ---------------------------------------------------------------------------
const QUEUE_KEY = 'routte_merchant_queue';

interface QueuedRedemption { clientKey: string; poiId: string; dealId: string; amount: number | null }

function loadQueue(): QueuedRedemption[] {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch { return []; }
}
function saveQueue(q: QueuedRedemption[]) {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch { /* ignore */ }
}
export function queueSize(): number { return loadQueue().length; }

function newKey(): string {
  try { return crypto.randomUUID(); } catch { return `k_${Date.now()}_${Math.round(performance.now())}`; }
}

async function postManual(item: QueuedRedemption): Promise<boolean> {
  const { data, error } = await rpc('record_manual_redemption', {
    p_poi_id: item.poiId, p_deal_id: item.dealId, p_client_key: item.clientKey, p_amount: item.amount,
  });
  return !error && data?.ok !== false;
}

/** Record a perk without scanning (offline-safe, idempotent). */
export async function recordManual(poiId: string, dealId: string, amount: number | null): Promise<{ queued: boolean }> {
  const item: QueuedRedemption = { clientKey: newKey(), poiId, dealId, amount };
  if (navigator.onLine && (await postManual(item))) return { queued: false };
  const q = loadQueue(); q.push(item); saveQueue(q);
  return { queued: true };
}

/** Retry queued manual entries; returns how many synced. */
export async function flushQueue(): Promise<number> {
  if (!navigator.onLine) return 0;
  const q = loadQueue();
  if (!q.length) return 0;
  const remaining: QueuedRedemption[] = [];
  let flushed = 0;
  for (const item of q) {
    if (await postManual(item)) flushed++;
    else remaining.push(item);
  }
  saveQueue(remaining);
  return flushed;
}

export async function getVenueStats(poiId: string, days: number): Promise<VenueStats> {
  const since = new Date(Date.now() - days * 86400000); since.setHours(0, 0, 0, 0);
  const { data } = await from('redemptions')
    .select('value_desc,amount,status,created_at')
    .eq('poi_id', poiId)
    .gte('created_at', since.toISOString())
    .limit(2000);
  const rows = (data || []) as any[];
  const confirmed = rows.filter((r) => r.status === 'confirmed');

  // bucket confirmed by day for the last `days`
  const buckets: Record<string, number> = {};
  for (let i = 0; i < days; i++) {
    const d = new Date(Date.now() - i * 86400000);
    buckets[d.toISOString().slice(0, 10)] = 0;
  }
  confirmed.forEach((r) => {
    const key = new Date(r.created_at).toISOString().slice(0, 10);
    if (key in buckets) buckets[key] += 1;
  });
  const daily = Object.entries(buckets)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([d, c]) => ({ d, c }));

  return {
    confirmed: confirmed.length,
    total: rows.length,
    saved: confirmed.reduce((s, r) => s + savedFrom(r.value_desc, r.amount), 0),
    daily,
  };
}

export async function getMyVenues(userId: string): Promise<Venue[]> {
  const { data } = await from('pois')
    .select('id,name,city').eq('claimed_by', userId).eq('is_active', true).order('name');
  return (data || []) as Venue[];
}

function describe(v: any): string {
  if (v && typeof v === 'object') {
    if ('pct' in v) return `${v.pct}% off`;
    if ('item' in v) return `Free ${v.item}`;
  }
  return 'perk';
}

/** Published deals at a venue + per-badge overrides, for the staff quick-view. */
export async function getVenueDeals(poiId: string): Promise<DealRow[]> {
  const { data } = await from('deals')
    .select('id,title,base_value, deal_badge_overrides(value, badges(icon))')
    .eq('poi_id', poiId).eq('status', 'published');
  return ((data || []) as any[]).map((d) => ({
    id: d.id,
    title: d.title,
    value_desc: describe(d.base_value),
    overrides: (d.deal_badge_overrides || []).map((o: any) => ({
      icon: o.badges?.icon ?? '🎫',
      value_desc: describe(o.value),
    })),
  }));
}

export async function verifyRedemption(token: string, poiId: string): Promise<Verdict> {
  const { data, error } = await rpc('verify_redemption', { p_token: token, p_poi_id: poiId });
  if (error) return { ok: false, reason: error.message };
  return (data || { ok: false, reason: 'failed' }) as Verdict;
}

export async function confirmRedemption(redemptionId: string, amount?: number): Promise<Verdict> {
  const { data, error } = await rpc('confirm_redemption', {
    p_redemption_id: redemptionId, p_amount: amount ?? null,
  });
  if (error) return { ok: false, reason: error.message };
  return (data || { ok: false, reason: 'failed' }) as Verdict;
}

export async function getTodayRedemptions(poiId: string): Promise<TodayRow[]> {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const { data } = await from('redemptions')
    .select('id,value_desc,amount,status,created_at')
    .eq('poi_id', poiId)
    .gte('created_at', start.toISOString())
    .order('created_at', { ascending: false })
    .limit(50);
  return (data || []) as TodayRow[];
}

// ---------------------------------------------------------------------------
// Portal: deal builder + venue registration
// ---------------------------------------------------------------------------

export interface BadgeOption { id: string; name: string; icon: string; source: string; tier: string | null }

export interface OverrideDraft { badgeId: string; kind: 'percent' | 'freebie'; pct?: number; item?: string }

export interface DealDraft {
  poiId: string;
  title: string;
  kind: 'percent' | 'freebie';
  pct?: number;
  item?: string;
  limitPerDay: number;
  requiredBadges: string[];
  overrides: OverrideDraft[];
}

export interface MyDeal {
  id: string;
  title: string | null;
  value_desc: string;
  status: string;
  admin_note: string | null;
  venue: string;
  overrides: { icon: string; value_desc: string }[];
  required: number;
}

const valueOf = (kind: 'percent' | 'freebie', pct?: number, item?: string) =>
  kind === 'percent' ? { pct: pct ?? 0 } : { item: item ?? 'item' };

export async function getBadgeCatalog(): Promise<BadgeOption[]> {
  const { data } = await from('badges')
    .select('id,name,icon,source,tier').eq('status', 'active').order('source');
  return (data || []) as BadgeOption[];
}

export async function createDeal(d: DealDraft): Promise<{ ok: boolean; error?: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };

  const { data: row, error } = await from('deals').insert({
    poi_id: d.poiId,
    created_by: user.id,
    title: d.title || null,
    kind: d.kind,
    base_value: valueOf(d.kind, d.pct, d.item),
    required_badges: d.requiredBadges,
    limit_per_day: d.limitPerDay,
    status: 'draft',
  }).select('id').single();
  if (error) return { ok: false, error: error.message };

  if (d.overrides.length) {
    const rows = d.overrides.map((o) => ({
      deal_id: row.id, badge_id: o.badgeId, value: valueOf(o.kind, o.pct, o.item),
    }));
    const { error: e2 } = await from('deal_badge_overrides').insert(rows);
    if (e2) return { ok: false, error: e2.message };
  }
  return { ok: true };
}

export async function submitDeal(id: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await from('deals').update({ status: 'pending' }).eq('id', id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function deleteDeal(id: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await from('deals').delete().eq('id', id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function getMyDeals(userId: string): Promise<MyDeal[]> {
  const { data } = await from('deals')
    .select('id,title,base_value,status,admin_note,required_badges, pois(name), deal_badge_overrides(value, badges(icon))')
    .eq('created_by', userId)
    .order('created_at', { ascending: false });
  return ((data || []) as any[]).map((d) => ({
    id: d.id,
    title: d.title,
    value_desc: describe(d.base_value),
    status: d.status,
    admin_note: d.admin_note,
    venue: d.pois?.name ?? 'Venue',
    required: (d.required_badges || []).length,
    overrides: (d.deal_badge_overrides || []).map((o: any) => ({
      icon: o.badges?.icon ?? '🎫', value_desc: describe(o.value),
    })),
  }));
}

export async function searchPois(q: string): Promise<Venue[]> {
  if (q.trim().length < 2) return [];
  const { data } = await from('pois')
    .select('id,name,city').ilike('name', `%${q.trim()}%`).eq('is_active', true).limit(20);
  return (data || []) as Venue[];
}

export async function submitClaim(
  poiId: string, businessName: string, email: string, phone: string, message: string,
): Promise<{ ok: boolean; error?: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };
  const { error } = await from('poi_claims').insert({
    poi_id: poiId,
    requester_id: user.id,
    business_name: businessName,
    contact_email: email,
    contact_phone: phone || null,
    message: message || null,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}
