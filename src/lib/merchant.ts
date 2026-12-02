// ROUTTE Merchant — client data layer (Phase 1 / W3).
// Talks to the Phase-1 RPCs (migration 20260705000000_passport_phase1.sql),
// not yet in the generated types, so we go through thin `as any` casts.
import { supabase } from '@/integrations/supabase/client';
import i18n from '@/i18n';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
const from = supabase.from.bind(supabase) as typeof supabase.from;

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

// Server reason codes → staff-facing text, in the app's language (they were
// English-only, read out at a Thai counter). Unknown codes fall through to the
// caller's generic message instead of showing a raw code.
const REASON_CODES = ['expired_or_used', 'no_deal_for_badges', 'limit_reached', 'monthly_limit', 'not_your_venue', 'unauthenticated', 'not_found', 'already_confirmed', 'expired', 'rate_limited', 'no_card', 'invalid_token', 'amount_out_of_range'] as const;
export const reasonText = (t: (k: string) => string, code?: string | null): string | null =>
  code && (REASON_CODES as readonly string[]).includes(code) ? t(`merchant.scan.reason.${code}`) : null;

// ---------------------------------------------------------------------------
// Offline manual entry: when the network is down, staff honor the perk and we
// queue a manual_entry (idempotent via client_key) to sync when back online.
// ---------------------------------------------------------------------------
// Keyed by the signed-in user: a shared till signs out and someone else signs
// in, and the queue must neither be replayed under their account (rejected and
// silently dropped) nor be lost. Each user's entries wait for that user.
const LEGACY_QUEUE_KEY = 'routte_merchant_queue';
const queueKey = (userId: string) => `${LEGACY_QUEUE_KEY}:${userId}`;

interface QueuedRedemption { clientKey: string; poiId: string; dealId: string; amount: number | null }

/** The signed-in user, from the local session (no network). */
async function sessionUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  } catch { return null; }
}

function readQueue(key: string): QueuedRedemption[] {
  try {
    const q = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(q) ? q : [];
  } catch { return []; }
}

function loadQueue(userId: string): QueuedRedemption[] {
  const q = readQueue(queueKey(userId));
  // One-time migration from the old shared key: entries written before the
  // queue was per-user belong to whoever signs in first, which on a terminal
  // is nearly always the account that queued them. Ownership is re-checked by
  // record_manual_redemption, so a wrong guess is rejected, never misfiled.
  try {
    const legacy = readQueue(LEGACY_QUEUE_KEY);
    if (legacy.length) {
      const seen = new Set(q.map((i) => i.clientKey));
      const merged = [...q, ...legacy.filter((i) => !seen.has(i.clientKey))];
      localStorage.setItem(queueKey(userId), JSON.stringify(merged));
      localStorage.removeItem(LEGACY_QUEUE_KEY);
      return merged;
    }
  } catch { /* ignore */ }
  return q;
}
function saveQueue(userId: string, q: QueuedRedemption[]) {
  try {
    if (q.length) localStorage.setItem(queueKey(userId), JSON.stringify(q));
    else localStorage.removeItem(queueKey(userId));
  } catch { /* ignore */ }
}
/** Entries the signed-in user recorded offline that haven't synced yet. */
export async function queueSize(): Promise<number> {
  const uid = await sessionUserId();
  return uid ? loadQueue(uid).length : 0;
}

function newKey(): string {
  try { return crypto.randomUUID(); } catch { return `k_${Date.now()}_${Math.round(performance.now())}`; }
}

// 'network' = the request never reached the server (safe to queue and retry);
// 'rejected' = the server saw it and said no (retrying will never succeed).
async function postManual(item: QueuedRedemption): Promise<{ status: 'ok' | 'rejected' | 'network'; reason?: string }> {
  try {
    const { data, error } = await rpc('record_manual_redemption', {
      p_poi_id: item.poiId, p_deal_id: item.dealId, p_client_key: item.clientKey, p_amount: item.amount,
    });
    if (error) {
      // PostgREST errors carry a code; a dead network yields a codeless error.
      return (error as any).code ? { status: 'rejected', reason: error.message } : { status: 'network' };
    }
    if (data?.ok === false) return { status: 'rejected', reason: data?.reason };
    return { status: 'ok' };
  } catch {
    return { status: 'network' };
  }
}

/** Record a perk without scanning (offline-safe, idempotent). Only network
 *  failures are queued — a server rejection is surfaced, never retried. */
export async function recordManual(
  poiId: string, dealId: string, amount: number | null,
): Promise<{ queued: boolean; rejected?: boolean; reason?: string }> {
  const item: QueuedRedemption = { clientKey: newKey(), poiId, dealId, amount };
  const res = navigator.onLine ? await postManual(item) : { status: 'network' as const };
  if (res.status === 'ok') return { queued: false };
  if (res.status === 'rejected') return { queued: false, rejected: true, reason: res.reason };
  const uid = await sessionUserId();
  if (!uid) return { queued: false, rejected: true, reason: 'unauthenticated' };
  const q = loadQueue(uid); q.push(item); saveQueue(uid, q);
  return { queued: true };
}

/** Retry the signed-in user's queued manual entries; returns how many synced. */
export async function flushQueue(): Promise<number> {
  if (!navigator.onLine) return 0;
  const uid = await sessionUserId();
  if (!uid) return 0;
  const q = loadQueue(uid);
  if (!q.length) return 0;
  const remaining: QueuedRedemption[] = [];
  let flushed = 0;
  for (const item of q) {
    const res = await postManual(item);
    if (res.status === 'ok') flushed++;
    else if (res.status === 'network') remaining.push(item);
    // 'rejected' items are dropped — the server will never accept them.
  }
  // Merge with anything queued while this flush was in flight.
  const sent = new Set(q.map((i) => i.clientKey));
  saveQueue(uid, [...remaining, ...loadQueue(uid).filter((i) => !sent.has(i.clientKey))]);
  return flushed;
}

// ── Venue insights (data product) — backed by merchant_poi_analytics RPC ────
export interface VenueInsights {
  days: number;
  redemptions: { count: number; baht_saved: number; customers: number };
  redemptionDaily: { d: string; n: number; baht: number }[];
  funnel: { matched: boolean; appeared?: number; picked?: number; visited?: number; skipped?: number };
  peakHours: { hour: number; n: number }[];   // 0..23, only non-zero hours
}

export async function getVenueInsights(poiId: string, days: number): Promise<VenueInsights> {
  const { data, error } = await rpc('merchant_poi_analytics', { p_poi_id: poiId, p_days: days });
  if (error) throw new Error(error.message);
  const r = (data || {}) as any;
  const peak = r.peak_hours || {};
  return {
    days: r.days ?? days,
    redemptions: {
      count: Number(r.redemptions?.count ?? 0),
      baht_saved: Number(r.redemptions?.baht_saved ?? 0),
      customers: Number(r.redemptions?.customers ?? 0),
    },
    redemptionDaily: (r.redemption_daily || []).map((x: any) => ({ d: x.d, n: Number(x.n), baht: Number(x.baht) })),
    funnel: r.funnel || { matched: false },
    peakHours: Object.entries(peak)
      .map(([h, n]) => ({ hour: Number(h), n: Number(n) }))
      .sort((a, b) => a.hour - b.hour),
  };
}

export async function getMyVenues(userId: string): Promise<Venue[]> {
  const { data, error } = await from('pois')
    .select('id,name,city').eq('claimed_by', userId).eq('is_active', true).order('name');
  // Distinguish "no venues" from "query failed" — a network error must not
  // funnel an existing merchant into /register.
  if (error) throw new Error(error.message);
  return (data || []) as Venue[];
}

/** Redemption rows store the English description ("10% off", "Free cake") the
 *  server wrote. Show it in the staff member's language when it is one of the
 *  two shapes we generate; anything else is the venue's own text and stays. */
export function localizeValue(s: string | null | undefined): string | null {
  if (!s) return null;
  const pct = s.match(/^(\d+(?:\.\d+)?)% off$/);
  if (pct) return i18n.t('merchant.deals.valuePct', { pct: pct[1] });
  const free = s.match(/^Free (.+)$/);
  if (free) return i18n.t('merchant.deals.valueFree', { item: free[1] });
  return s;
}

function describe(v: any): string {
  if (v && typeof v === 'object') {
    if ('pct' in v) return i18n.t('merchant.deals.valuePct', { pct: v.pct });
    if ('item' in v) return i18n.t('merchant.deals.valueFree', { item: v.item });
  }
  return i18n.t('merchant.deals.valuePerk');
}

/** Published deals at a venue + per-badge overrides, for the staff quick-view. */
export async function getVenueDeals(poiId: string): Promise<DealRow[]> {
  const { data, error } = await from('deals')
    .select('id,title,base_value, deal_badge_overrides(value, badges(icon))')
    .eq('poi_id', poiId).eq('status', 'published');
  if (error) throw new Error(error.message);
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
  const { data, error } = await from('redemptions')
    .select('id,value_desc,amount,status,created_at')
    .eq('poi_id', poiId)
    .gte('created_at', start.toISOString())
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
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
  const { data, error } = await from('badges')
    .select('id,name,icon,source,tier').eq('status', 'active').order('source');
  // An empty catalogue lets a merchant build a perk with no targeting and never
  // learn why the badge list was blank — so a failure is thrown, not hidden.
  if (error) throw new Error(error.message);
  return (data || []) as BadgeOption[];
}

export async function createDeal(d: DealDraft, submit = false): Promise<{ ok: boolean; error?: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'not_signed_in' };

  // An emptied % box arrives as 0 (or NaN), which valueOf would store as a
  // "0% off" perk. Refuse it here as well as in the builder.
  const validValue = (kind: 'percent' | 'freebie', pct?: number, item?: string) =>
    kind === 'percent'
      ? typeof pct === 'number' && Number.isFinite(pct) && pct > 0 && pct <= 100
      : !!item?.trim();
  if (!validValue(d.kind, d.pct, d.item)) return { ok: false, error: 'invalid_value' };
  if (d.overrides.some((o) => !validValue(o.kind, o.pct, o.item))) return { ok: false, error: 'invalid_override' };

  // With overrides, insert as a draft and submit only once they've landed: a
  // failed override insert can then be rolled back (the delete policy covers
  // drafts, not 'pending'), so the merchant's retry doesn't leave a duplicate
  // perk — one of them without its badge values — in the admin queue.
  const twoStep = submit && d.overrides.length > 0;
  const { data: row, error } = await from('deals').insert({
    poi_id: d.poiId,
    created_by: user.id,
    title: d.title || null,
    kind: d.kind,
    base_value: valueOf(d.kind, d.pct, d.item?.trim()),
    required_badges: d.requiredBadges,
    limit_per_day: d.limitPerDay,
    status: submit && !twoStep ? 'pending' : 'draft', // "Submit for approval" → admin queue
  }).select('id').single();
  if (error) return { ok: false, error: error.message };

  const rollback = async () => {
    const { data: gone, error: e3 } = await from('deals').delete().eq('id', row.id).select('id');
    if (e3 || !gone?.length) console.error('createDeal rollback failed', row.id, e3?.message ?? 'no row deleted');
  };

  if (d.overrides.length) {
    const rows = d.overrides.map((o) => ({
      deal_id: row.id, badge_id: o.badgeId, value: valueOf(o.kind, o.pct, o.item?.trim()),
    }));
    const { error: e2 } = await from('deal_badge_overrides').insert(rows);
    if (e2) { await rollback(); return { ok: false, error: e2.message }; }
  }
  if (twoStep) {
    const { error: e4 } = await from('deals').update({ status: 'pending' }).eq('id', row.id);
    if (e4) { await rollback(); return { ok: false, error: e4.message }; }
  }
  return { ok: true };
}

export async function submitDeal(id: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await from('deals').update({ status: 'pending' }).eq('id', id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function deleteDeal(id: string): Promise<{ ok: boolean; error?: string }> {
  // RLS turns a refused delete into "0 rows, no error" — which was reported as
  // "Deleted" while the perk stayed. Ask for the rows back and count them.
  const { data, error } = await from('deals').delete().eq('id', id).select('id');
  if (error) return { ok: false, error: error.message };
  if (!data?.length) return { ok: false, error: 'not_deleted' };
  return { ok: true };
}

export async function getMyDeals(userId: string): Promise<MyDeal[]> {
  // On failure this renders "No perks yet — create your first perk", which
  // invites a duplicate of a perk the merchant already has.
  const { data, error } = await from('deals')
    .select('id,title,base_value,status,admin_note,required_badges, pois(name), deal_badge_overrides(value, badges(icon))')
    .eq('created_by', userId)
    .order('created_at', { ascending: false });
  // A failure must not render as "No perks yet" — that invites a duplicate of a
  // perk the merchant already has. Throw; the screen offers a retry.
  if (error) throw new Error(error.message);
  return ((data || []) as any[]).map((d) => ({
    id: d.id,
    title: d.title,
    value_desc: describe(d.base_value),
    status: d.status,
    admin_note: d.admin_note,
    venue: d.pois?.name ?? i18n.t('merchant.common.venue'),
    required: (d.required_badges || []).length,
    overrides: (d.deal_badge_overrides || []).map((o: any) => ({
      icon: o.badges?.icon ?? '🎫', value_desc: describe(o.value),
    })),
  }));
}

export async function searchPois(q: string): Promise<Venue[]> {
  if (q.trim().length < 2) return [];
  const { data, error } = await from('pois')
    .select('id,name,city').ilike('name', `%${q.trim()}%`).eq('is_active', true).limit(20);
  // No results is rendered as "we don't have your venue — request we add it", so
  // a failed search makes merchants file duplicates of venues we already list.
  // Throw; the screen offers a retry.
  if (error) throw new Error(error.message);
  return (data || []) as Venue[];
}

export async function submitClaim(
  poiId: string, businessName: string, email: string, phone: string, message: string,
): Promise<{ ok: boolean; error?: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'not_signed_in' };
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

// Request Routte add a venue that isn't in the directory yet (closes the
// "No match" dead-end in registration).
export type VenueType = 'activity' | 'place' | 'restaurant';

export async function requestVenue(
  name: string, city: string, googleUrl: string, note: string, type?: VenueType | null,
): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await rpc('request_venue', {
    p_name: name, p_city: city || null, p_google_url: googleUrl || null, p_note: note || null, p_type: type || null,
  });
  if (error || !data?.ok) return { ok: false, error: error?.message || 'request_failed' };
  return { ok: true };
}

// Void a still-'verified' (previewed, not confirmed) redemption — used when the
// merchant cancels/closes the scan before applying it.
export async function voidRedemption(redemptionId: string): Promise<{ ok: boolean; error?: string }> {
  // The row auto-voids via the stale sweep, but until it runs the redemption
  // counts against the member's daily limit — so the caller has to be able to
  // tell staff it didn't land, rather than this swallowing it. supabase.rpc
  // reports failure in `error`, and the function itself answers {ok:false,
  // reason} for a row it won't void; both used to vanish in an empty catch.
  try {
    const { data, error } = await (supabase.rpc as any)('void_redemption', { p_redemption_id: redemptionId });
    if (error) return { ok: false, error: error.message };
    if (data && data.ok === false) return { ok: false, error: data.reason || 'failed' };
    return { ok: true };
  } catch (e) {
    console.error('voidRedemption failed', String(e));
    return { ok: false, error: String(e) };
  }
}

// ---------- Scan-to-pay (charge the member's saved card) ----------

export interface PayState {
  optedIn: boolean;
  payoutsEnabled: boolean;
  commissionPct: number;
  todayGross: number;      // succeeded charges today
  pendingNet: number;      // succeeded, not yet paid out (all time)
}


export async function getPayState(poiId: string): Promise<PayState> {
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const anyFrom = (t: string) => (supabase as any).from(t);
  // Every succeeded charge, page by page: a cap (it was 500) silently dropped
  // the oldest unpaid charges from "net to you" on a busy venue. Paid-out rows
  // only matter for today's gross, so the scan is limited to rows that are
  // unpaid or from today.
  const PAGE = 1000;
  const loadCharges = async (): Promise<{ rows: any[]; error: { message: string } | null }> => {
    const rows: any[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await anyFrom('pos_charges').select('id, amount, net_amount, created_at, payout_id')
        .eq('poi_id', poiId).eq('status', 'succeeded')
        .or(`payout_id.is.null,created_at.gte."${dayStart.toISOString()}"`)
        .order('created_at', { ascending: false }).order('id', { ascending: true })
        .range(offset, offset + PAGE - 1);
      if (error) return { rows, error };
      rows.push(...(data || []));
      if (!data || data.length < PAGE) return { rows, error: null };
    }
  };
  const [msaRes, chargesRes] = await Promise.all([
    anyFrom('merchant_stripe_accounts').select('payouts_enabled, commission_pct').eq('poi_id', poiId).maybeSingle(),
    loadCharges(),
  ]);
  // Throw rather than fall back to zeros. Returning optedIn:false / ฿0 owed on a
  // failed read is indistinguishable from a genuinely un-onboarded venue with no
  // sales — a live venue would be shown "Set up payments" and told it is owed
  // nothing. An error the caller must handle is the honest answer.
  const err = msaRes.error || chargesRes.error;
  if (err) {
    console.error('getPayState failed', err.message);
    throw new Error(err.message);
  }
  const msa = msaRes.data;
  const rows = chargesRes.rows;
  return {
    optedIn: !!msa,
    payoutsEnabled: !!msa?.payouts_enabled,
    commissionPct: Number(msa?.commission_pct ?? 10),
    todayGross: rows.filter((c) => new Date(c.created_at) >= dayStart).reduce((s, c) => s + Number(c.amount), 0),
    pendingNet: rows.filter((c) => !c.payout_id).reduce((s, c) => s + Number(c.net_amount), 0),
  };
}

// Start (or continue) Stripe Express onboarding — returns a redirect URL.
export async function startConnectOnboarding(poiId: string): Promise<{ url?: string; error?: string }> {
  const { data, error } = await supabase.functions.invoke('create-connect-account', { body: { poi_id: poiId } });
  if (error) return { error: error.message };
  return data as { url?: string; error?: string };
}

// Re-sync charges/payouts_enabled from Stripe after onboarding returns.
export async function syncConnectStatus(poiId: string): Promise<{ payouts_enabled?: boolean; error?: string }> {
  const { data, error } = await supabase.functions.invoke('create-connect-account', { body: { poi_id: poiId, action: 'status' } });
  if (error) return { error: error.message };
  return data as { payouts_enabled?: boolean; error?: string };
}

// Charge the scanned member's saved card. Money lands in Routte's balance;
// the venue is settled net of commission by the nightly payout.
// Ask the member to approve a charge (no money moves yet). Returns the pending
// charge id; the merchant then watches it resolve via realtime/awaitChargeResult.
export async function requestCharge(token: string, poiId: string, amount: number): Promise<{
  ok: boolean; charge_id?: string; amount?: number; member_name?: string; error?: string; message?: string;
}> {
  const { data, error } = await supabase.functions.invoke('request-charge', {
    body: { token, poi_id: poiId, amount },
  });
  if (error) {
    try {
      const body = await (error as any).context?.json?.();
      if (body) return { ok: false, error: body.error, message: body.message || body.error };
    } catch { /* fall through */ }
    return { ok: false, error: error.message, message: error.message };
  }
  return data as { ok: boolean; charge_id?: string; amount?: number; member_name?: string };
}

// Merchant abandons a still-pending charge (closed the sheet before the member
// approved) — voids it server-side so the member can't approve it later.
//
// Never throws — check `ok`. A 409 carries the reason the row couldn't be
// cancelled ('not_pending': the member already acted; 'processing': Stripe
// already has it), and the caller must re-read the charge rather than assume
// it's dead. functions.invoke hides that body behind a generic non-2xx
// message, so dig it out the same way requestCharge does.
export async function cancelCharge(chargeId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.functions.invoke('cancel-charge', { body: { charge_id: chargeId } });
    if (error) {
      try {
        const body = await (error as { context?: Response }).context?.json?.();
        if (body?.error) return { ok: false, error: body.error };
      } catch { /* fall through */ }
      return { ok: false, error: error.message };
    }
    return (data as { ok: boolean; error?: string }) ?? { ok: false, error: 'empty_response' };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

// Wait for the member's decision on a pending charge — realtime first, with a
// slow poll as a safety net, and an overall timeout.
export async function awaitChargeResult(
  // Must stay under confirm-charge's 5-minute staleness window but comfortably
  // above how long a member actually takes: unlock the phone, open Routte, read
  // the amount, tap Pay. At 90s the terminal gave up first, reported failure,
  // and cancelled a charge the member was still in the middle of approving —
  // the terminal said declined while the card was charged.
  chargeId: string, timeoutMs = 4 * 60_000,
): Promise<{ status: 'succeeded' | 'declined' | 'failed' | 'timeout'; failure_reason?: string }> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (r: { status: 'succeeded' | 'declined' | 'failed' | 'timeout'; failure_reason?: string }) => {
      if (done) return; done = true;
      clearInterval(poll); clearTimeout(timer); try { supabase.removeChannel(ch); } catch { /* noop */ }
      resolve(r);
    };
    // 'charging' is transient — confirm-charge writes it the instant the member
    // taps Pay, before Stripe has been called. Treating it as terminal resolved
    // this promise immediately, and MerchantScan has no case for it, so staff
    // were told "Card was declined" on every successful payment.
    // 'processing' (Stripe holds a PaymentIntent, outcome not back yet) is
    // likewise not an answer.
    const PENDING_STATUSES = new Set(['pending', 'charging', 'processing']);
    const check = (row: any) => {
      if (row && row.status && !PENDING_STATUSES.has(row.status)) {
        finish({ status: row.status, failure_reason: row.failure_reason });
      }
    };
    const ch = supabase
      .channel(`poscharge:${chargeId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pos_charges', filter: `id=eq.${chargeId}` }, (p) => check(p.new))
      .subscribe();
    const poll = setInterval(async () => {
      const { data } = await (supabase as any).from('pos_charges').select('status, failure_reason').eq('id', chargeId).maybeSingle();
      check(data);
    }, 3000);
    const timer = setTimeout(() => finish({ status: 'timeout' }), timeoutMs);
  });
}

// Recent scan-to-pay charges for the venue (refund surface).
export interface PosChargeRow {
  id: string; amount: number; net_amount: number; status: string; created_at: string;
  /** Set once the nightly payout transferred it — no longer refundable here. */
  payout_id: string | null;
}
/** Read a charge's current status — used when the terminal's own wait expires
 *  and it must not guess. */
export async function getChargeStatus(chargeId: string): Promise<{ status: string; failure_reason: string | null } | null> {
  const { data, error } = await (supabase as any).from('pos_charges')
    .select('status, failure_reason').eq('id', chargeId).maybeSingle();
  if (error) { console.error('getChargeStatus failed', error.message); return null; }
  return data ?? null;
}

export async function getRecentCharges(poiId: string, limit = 10): Promise<PosChargeRow[]> {
  const { data, error } = await (supabase as any).from('pos_charges')
    .select('id, amount, net_amount, status, created_at, payout_id')
    .eq('poi_id', poiId).order('created_at', { ascending: false }).limit(limit);
  // An empty list silently hides the refund buttons, so a venue that just
  // mis-charged a customer would have no way to undo it and no idea why.
  if (error) {
    console.error('getRecentCharges failed', error.message);
    throw new Error(error.message);
  }
  return (data || []) as PosChargeRow[];
}

// Full refund of a mistaken charge — commission returns too; member made whole.
export async function refundPosCharge(chargeId: string): Promise<{ ok: boolean; error?: string; code?: string }> {
  const { data, error } = await supabase.functions.invoke('refund-pos-charge', { body: { charge_id: chargeId } });
  if (error) {
    try {
      const body = await (error as any).context?.json?.();
      // code: 'already_settled' (paid out — support handles it), 'not_refundable', …
      if (body) return { ok: false, error: body.message || body.error, code: body.error };
    } catch { /* fall through */ }
    return { ok: false, error: error.message };
  }
  return data as { ok: boolean; error?: string };
}

// ── Experience network (migration 20260923120000_experience_network.sql) ────
// Everything below is optional until that migration is applied: reads return
// `null` (not an error) when the RPC or table is missing, so the screens can
// say "coming soon" instead of breaking the terminal a venue takes money on.

const missing = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST202' || e.code === 'PGRST205' || e.code === '42P01' || e.code === '42883'
    || /does not exist|could not find/i.test(e.message || ''));

/** The four numbers on the merchant Home screen. */
export interface HomeStats {
  days: number;
  discovered: number;
  added: number;
  arrived: number;
  saved: number;
  travellers: { persona: string; n: number }[];
}

export async function getHomeStats(poiId: string, days = 7): Promise<HomeStats | null> {
  const { data, error } = await rpc('merchant_home_stats', { p_poi_id: poiId, p_days: days });
  if (missing(error)) return null;
  if (error) throw new Error(error.message);
  const r = (data || {}) as any;
  return {
    days: Number(r.days ?? days),
    discovered: Number(r.discovered ?? 0),
    added: Number(r.added ?? 0),
    arrived: Number(r.arrived ?? 0),
    saved: Number(r.saved ?? 0),
    travellers: Array.isArray(r.travellers) ? r.travellers.map((x: any) => ({ persona: String(x.persona), n: Number(x.n) })) : [],
  };
}

/** A venue's own record, Experience Object layers included when present. */
export interface MyPlace {
  id: string;
  name: string;
  city: string | null;
  category: string | null;
  opening_hours: string | null;
  phone: string | null;
  price_range: string | null;
  website: string | null;
  social_url: string | null;
  photo_url: string | null;
  cover_photo_url: string | null;
  story: string | null;
  host_name: string | null;
  host_role: string | null;
  since_year: number | null;
  moods: string[];
  best_time: string[];
}

export async function getMyPlace(poiId: string): Promise<MyPlace> {
  // '*' so the story columns come back when they exist and are simply absent
  // before the migration, instead of failing the whole read.
  const { data, error } = await from('pois').select('*').eq('id', poiId).maybeSingle();
  if (error) throw new Error(error.message);
  const r = (data || {}) as any;
  return {
    id: r.id, name: r.name, city: r.city ?? null, category: r.category ?? null,
    opening_hours: r.opening_hours ?? null, phone: r.phone ?? null, price_range: r.price_range ?? null,
    website: r.website ?? null, social_url: r.social_url ?? null,
    photo_url: r.photo_url ?? null, cover_photo_url: r.cover_photo_url ?? null,
    story: r.story ?? null, host_name: r.host_name ?? null, host_role: r.host_role ?? null,
    since_year: typeof r.since_year === 'number' ? r.since_year : null,
    moods: Array.isArray(r.moods) ? r.moods : [], best_time: Array.isArray(r.best_time) ? r.best_time : [],
  };
}

export interface PlaceFacts {
  opening_hours?: string; phone?: string; price_range?: string; website?: string; social_url?: string;
}

export async function updateMyPlace(poiId: string, f: PlaceFacts): Promise<{ ok: boolean; unavailable?: boolean; error?: string }> {
  const { error } = await rpc('update_my_place', {
    p_poi_id: poiId,
    p_opening_hours: f.opening_hours ?? null,
    p_phone: f.phone ?? null,
    p_price_range: f.price_range ?? null,
    p_website: f.website ?? null,
    p_social_url: f.social_url ?? null,
    p_cover_photo_url: null,
  });
  if (missing(error)) return { ok: false, unavailable: true };
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export interface StoryDraft {
  story: string;
  host_name?: string | null;
  host_role?: string | null;
  since_year?: number | null;
  moods?: string[];
  best_time?: string[];
  // Experience v2 — the things a regular would tell you
  best_moment?: string | null;
  good_for?: string[];
  order_this?: string | null;
  insider_tip?: string | null;
  avoid_when?: string | null;
}

/** Engine-assisted structuring of the owner's own words. Never invents facts. */
export async function structureStory(poiId: string, text: string): Promise<StoryDraft & { error?: string }> {
  const { data, error } = await supabase.functions.invoke('structure-story', { body: { poi_id: poiId, text } });
  if (error) return { story: '', error: error.message };
  if ((data as any)?.error) return { story: '', error: (data as any).error };
  return data as StoryDraft;
}

export interface StorySubmission extends StoryDraft {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string | null;
  created_at: string;
}

export async function getStorySubmissions(poiId: string): Promise<StorySubmission[] | null> {
  const { data, error } = await (from as any)('poi_story_submissions')
    .select('id,story,host_name,host_role,since_year,moods,best_time,status,review_note,created_at')
    .eq('poi_id', poiId).order('created_at', { ascending: false }).limit(5);
  if (missing(error)) return null;
  if (error) throw new Error(error.message);
  return (data || []) as StorySubmission[];
}

export async function submitStory(poiId: string, userId: string, d: StoryDraft): Promise<{ ok: boolean; unavailable?: boolean; error?: string }> {
  const { error } = await (from as any)('poi_story_submissions').insert({
    poi_id: poiId,
    submitted_by: userId,
    story: d.story.trim(),
    host_name: d.host_name?.trim() || null,
    host_role: d.host_role?.trim() || null,
    since_year: d.since_year || null,
    moods: d.moods || [],
    best_time: d.best_time || [],
    best_moment: d.best_moment?.trim() || null,
    good_for: d.good_for || [],
    order_this: d.order_this?.trim() || null,
    insider_tip: d.insider_tip?.trim() || null,
    avoid_when: d.avoid_when?.trim() || null,
  });
  if (missing(error)) return { ok: false, unavailable: true };
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** One-tap live signals ("Sold out", "Live music tonight", …). */
export type LiveKind = 'sold_out' | 'closing_early' | 'live_music' | 'special' | 'busy' | 'quiet';
export interface LiveUpdate { id: string; kind: LiveKind; note: string | null; created_at: string; expires_at: string }

export async function getLiveUpdates(poiId: string): Promise<LiveUpdate[] | null> {
  const { data, error } = await (from as any)('poi_live_updates')
    .select('id,kind,note,created_at,expires_at')
    .eq('poi_id', poiId).gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });
  if (missing(error)) return null;
  if (error) throw new Error(error.message);
  return (data || []) as LiveUpdate[];
}

export async function postLiveUpdate(poiId: string, kind: LiveKind, hours?: number, note?: string): Promise<{ ok: boolean; unavailable?: boolean; error?: string }> {
  const { error } = await rpc('post_live_update', {
    p_poi_id: poiId, p_kind: kind, p_hours: hours ?? null, p_note: note?.trim() || null,
  });
  if (missing(error)) return { ok: false, unavailable: true };
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function clearLiveUpdate(id: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await rpc('clear_live_update', { p_id: id });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** How many Routte guests a venue takes today — its own setting, free. */
export interface RoutteCapacity { cap: number | null; paused: boolean; today: number; week: number; full: boolean }

export async function getRoutteCapacity(poiId: string): Promise<RoutteCapacity | null> {
  const { data, error } = await rpc('my_routte_capacity', { p_poi_id: poiId });
  if (missing(error)) return null;
  if (error) throw new Error(error.message);
  return data as RoutteCapacity;
}

export async function setRoutteCapacity(poiId: string, cap: number | null, pauseToday: boolean): Promise<void> {
  const { error } = await rpc('set_routte_capacity', { p_poi_id: poiId, p_cap: cap, p_pause_today: pauseToday });
  if (error) throw new Error(error.message);
}
