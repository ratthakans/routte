// Data layer for the Route Pass admin screens (contract v2, migration 20261204090000_route_pass_v2).
//
// Every screen reads and writes through this one module. Two backends:
//   - live: Supabase tables, RPCs and the pass-refund edge function
//   - mock: an in-memory store with the same shapes and the same rules
//     (route go-live checks, payout run state machine), so the screens can be
//     clicked through without a backend.
// Mock is on when VITE_ADMIN_PASS_MOCK=1, or when localStorage
// `routte_admin_pass_mock` is "1" (toggle with setMockMode()).
//
// Money is integer satang everywhere in here; screens show it through thb().
import { supabase } from '@/integrations/supabase/client';
import { invokeFn } from '@/lib/invokeFn';

export type Vibe = 'slow_architectural' | 'heritage_local' | 'craft_zero_proof';
export type RouteKind = 'full' | 'half';
export type RouteStatus = 'draft' | 'live' | 'paused';
export type PartnerKind = 'hotel' | 'creator' | 'ota';
export type OrderStatus = 'pending' | 'paid' | 'expired' | 'refunded' | 'cancelled';
export type RunStatus = 'draft' | 'locked' | 'paid';
export type PayeeKind = 'merchant' | 'partner';

export const VIBES: { value: Vibe; label: string }[] = [
  { value: 'slow_architectural', label: 'Slow & architectural' },
  { value: 'heritage_local', label: 'Heritage & local' },
  { value: 'craft_zero_proof', label: 'Craft & zero-proof' },
];

export interface PassRoute {
  id: string; slug: string; city: string; area: string; vibe: Vibe; kind: RouteKind;
  title_th: string; title_en: string; blurb_th: string | null; blurb_en: string | null;
  hero_url: string | null; price_satang: number; store_value_satang: number; valid_days: number;
  status: RouteStatus; curator_partner_id: string | null;
}
export interface PassStop {
  id: string; route_id: string; position: number; poi_id: string | null; poi_name?: string;
  time_slot: string; title_th: string; title_en: string; menu_th: string; menu_en: string;
  why_th: string | null; why_en: string | null; story_th: string | null; story_en: string | null;
  audio_url: string | null; store_value_satang: number; merchant_budget_satang: number;
}
export interface Partner {
  id: string; kind: PartnerKind; name: string; ref_code: string; commission_bp: number;
  contact_email: string | null; is_juristic: boolean; active: boolean;
}
export interface PayoutAccount { partner_id: string; bank: string | null; account_name: string | null; account_no: string | null; tax_id: string | null }
export interface OrderRow {
  id: string; buyer_email: string; buyer_name: string | null; status: OrderStatus; amount_satang: number;
  refunded_satang: number; ref_code: string | null; partner_commission_satang: number; paid_at: string | null;
  expires_at: string | null; created_at: string; route_slug: string; redeemed_stops: number;
}
export interface Redemption { order_id: string; stop_id: string; poi_id: string; status: 'confirmed' | 'voided'; redeemed_at: string }
export interface PayoutRun {
  id: string; payee_kind: PayeeKind; period_start: string; period_end: string; status: RunStatus;
  paid_at: string | null; paid_ref: string | null; created_at: string;
}
export interface PayoutLine {
  id: number; payout_run_id: string; payee_kind: PayeeKind; payee_id: string; order_id: string; stop_id: string | null;
  amount_satang: number; wht_satang: number; vat_satang: number;
}
export interface BuildResult { run_id: string; lines: number; gross_satang: number; wht_satang: number }
export interface AuditRow { id: number; actor: string | null; action: string; target_kind: string | null; target_id: string | null; detail: Record<string, unknown>; created_at: string }
export interface PoiLite { id: string; name: string; city: string }

const FLAG = 'routte_admin_pass_mock';
export const isMockMode = (): boolean => {
  if (import.meta.env.VITE_ADMIN_PASS_MOCK === '1') return true;
  try { return localStorage.getItem(FLAG) === '1'; } catch { return false; }
};
export const setMockMode = (on: boolean) => {
  try { localStorage.setItem(FLAG, on ? '1' : '0'); } catch { /* ignore */ }
};

// ------------------------------------------------------------------- money
export const thb = (satang: number): string => {
  const v = Math.round(satang) / 100;
  return `฿${v.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
};
export const satangFromBaht = (v: string | number): number => Math.round((Number(v) || 0) * 100);
export const bahtFromSatang = (s: number): string => String(Math.round(s) / 100);
export const pctFromBp = (bp: number): string => String(bp / 100);
export const bpFromPct = (v: string | number): number => Math.round((Number(v) || 0) * 100);

// Mirror of the server's go-live rules (_pass_route_check), so the checklist is live as you type.
export interface RouteCheck { key: string; label: string; ok: boolean }
export interface RouteTotals {
  stops: number; expectedStops: number; value: number; budget: number; margin: number; checks: RouteCheck[]; ready: boolean;
}
export const routeTotals = (r: Pick<PassRoute, 'price_satang' | 'store_value_satang' | 'kind'>, stops: Pick<PassStop, 'poi_id' | 'store_value_satang' | 'merchant_budget_satang'>[]): RouteTotals => {
  const expected = r.kind === 'half' ? 3 : 4;
  const value = stops.reduce((s, x) => s + (x.store_value_satang || 0), 0);
  const budget = stops.reduce((s, x) => s + (x.merchant_budget_satang || 0), 0);
  const checks: RouteCheck[] = [
    { key: 'stops', label: `${expected} stops (has ${stops.length})`, ok: stops.length === expected },
    { key: 'venues', label: 'Every stop has a venue', ok: stops.length > 0 && stops.every((s) => !!s.poi_id) },
    { key: 'value', label: `Stop values add up to ${thb(r.store_value_satang)} (now ${thb(value)})`, ok: value === r.store_value_satang },
    { key: 'budget', label: `Merchant budget ${thb(budget)} is below the price ${thb(r.price_satang)}`, ok: budget < r.price_satang },
  ];
  return { stops: stops.length, expectedStops: expected, value, budget, margin: r.price_satang - budget, checks, ready: checks.every((c) => c.ok) };
};

export const refUrl = (slug: string, ref: string) => `https://routte.to/pass/${slug}?ref=${encodeURIComponent(ref)}`;

export const REFUND_ERRORS: Record<string, string> = {
  reason_required: 'Give a reason (at least 3 characters).',
  not_refundable: 'This order cannot be refunded (not paid, or nothing left to refund).',
  bad_amount: 'That amount is not valid for this order.',
  forbidden: 'Only admins can refund.',
};

// ---------------------------------------------------------------- mock store
const uid = () => Math.random().toString(36).slice(2, 10);
const ago = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
const MOCK_POIS: PoiLite[] = [
  { id: 'poi-1', name: 'Sino House Café', city: 'Phuket' },
  { id: 'poi-2', name: 'Thalang Road Noodles', city: 'Phuket' },
  { id: 'poi-3', name: 'Soi Romanee Gallery', city: 'Phuket' },
  { id: 'poi-4', name: 'Old Town Zero-Proof Bar', city: 'Phuket' },
  { id: 'poi-5', name: 'Baba Sweets', city: 'Phuket' },
];
const mkStop = (i: number, poi: PoiLite, slot: string, sv: number, mb: number): PassStop => ({
  id: `s${i}`, route_id: 'r1', position: i, poi_id: poi.id, poi_name: poi.name, time_slot: slot,
  title_th: `จุดที่ ${i}`, title_en: `Stop ${i}`, menu_th: 'เซ็ตเมนู', menu_en: 'Set menu', why_th: null, why_en: null,
  story_th: null, story_en: 'A short local story.', audio_url: null,
  store_value_satang: sv * 100, merchant_budget_satang: mb * 100,
});
const db = {
  routes: [{
    id: 'r1', slug: 'phuket-old-town-heritage', city: 'Phuket', area: 'Old Town', vibe: 'heritage_local' as Vibe, kind: 'full' as RouteKind,
    title_th: 'เมืองเก่าภูเก็ต', title_en: 'Phuket Old Town — Heritage & local', blurb_th: null, blurb_en: 'Four stops through shophouse streets.',
    hero_url: null, price_satang: 129000, store_value_satang: 155000, valid_days: 30, status: 'live' as RouteStatus, curator_partner_id: null,
  }] as PassRoute[],
  stops: [
    mkStop(1, MOCK_POIS[0], '09:00', 400, 180), mkStop(2, MOCK_POIS[1], '11:30', 350, 180),
    mkStop(3, MOCK_POIS[2], '14:00', 400, 180), mkStop(4, MOCK_POIS[3], '16:30', 400, 180),
  ] as PassStop[],
  partners: [
    { id: 'p1', kind: 'hotel', name: 'Sino Boutique Hotel', ref_code: 'sino', commission_bp: 1500, contact_email: 'desk@example.com', is_juristic: true, active: true },
    { id: 'p2', kind: 'creator', name: 'Mali Eats', ref_code: 'mali', commission_bp: 500, contact_email: null, is_juristic: false, active: true },
    { id: 'p3', kind: 'ota', name: 'Klook', ref_code: 'klook', commission_bp: 2000, contact_email: null, is_juristic: true, active: true },
  ] as Partner[],
  accounts: [{ partner_id: 'p1', bank: 'KBank', account_name: 'Sino Boutique Co., Ltd.', account_no: '123-4-56789-0', tax_id: '0105559999999' }] as PayoutAccount[],
  orders: [
    { id: 'o1', route_id: 'r1', buyer_email: 'anna@example.com', buyer_name: 'Anna', status: 'paid', amount_satang: 129000, refunded_satang: 0, ref_code: 'sino', partner_id: 'p1', partner_commission_satang: 19350, paid_at: ago(3), expires_at: ago(-27), created_at: ago(3) },
    { id: 'o2', route_id: 'r1', buyer_email: 'tom@example.com', buyer_name: 'Tom', status: 'paid', amount_satang: 129000, refunded_satang: 0, ref_code: 'klook', partner_id: 'p3', partner_commission_satang: 25800, paid_at: ago(2), expires_at: ago(-28), created_at: ago(2) },
    { id: 'o3', route_id: 'r1', buyer_email: 'som@example.com', buyer_name: null, status: 'pending', amount_satang: 129000, refunded_satang: 0, ref_code: null, partner_id: null, partner_commission_satang: 0, paid_at: null, expires_at: null, created_at: ago(0) },
  ] as (OrderRow & { route_id: string; partner_id: string | null })[],
  redemptions: [
    { order_id: 'o1', stop_id: 's1', poi_id: 'poi-1', status: 'confirmed', redeemed_at: ago(2) },
    { order_id: 'o1', stop_id: 's2', poi_id: 'poi-2', status: 'confirmed', redeemed_at: ago(2) },
    { order_id: 'o2', stop_id: 's1', poi_id: 'poi-1', status: 'confirmed', redeemed_at: ago(1) },
  ] as Redemption[],
  runs: [] as PayoutRun[],
  lines: [] as PayoutLine[],
  audit: [] as AuditRow[],
};
let lineSeq = 1; let auditSeq = 1;
const logMock = (action: string, kind: string, id: string, detail: Record<string, unknown> = {}) =>
  db.audit.unshift({ id: auditSeq++, actor: 'you', action, target_kind: kind, target_id: id, detail, created_at: new Date().toISOString() });
const delay = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(structuredClone(v)), 120));
const fail = (m: string) => Promise.reject(new Error(m));
const sb = supabase as any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the generated types lag the pass tables
const sbErr = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
const dateInBkk = (iso: string) => new Date(new Date(iso).getTime() + 7 * 3600000).toISOString().slice(0, 10);

// Server-side message for a failed go-live, mirrored in mock mode.
const goLiveError = (r: PassRoute, stops: PassStop[]): string | null => {
  const t = routeTotals(r, stops);
  const n = t.expectedStops;
  if (stops.length !== n) return `a ${r.kind} route needs ${n} stops (has ${stops.length})`;
  if (t.value !== r.store_value_satang) return `stop values (${t.value}) must add up to the route store value (${r.store_value_satang})`;
  if (t.budget >= r.price_satang) return `merchant budget (${t.budget}) must be below the price (${r.price_satang})`;
  return null;
};

export const SLUG_RE = /^[a-z0-9-]{3,80}$/;
export const REF_RE = /^[a-z0-9-]{3,40}$/;

// ---------------------------------------------------------------- public API
export const passApi = {
  // -------- routes
  async listRoutes(): Promise<PassRoute[]> {
    if (isMockMode()) return delay(db.routes);
    const { data, error } = await sb.from('pass_routes').select('*').order('city').order('area').order('vibe');
    sbErr(error); return data || [];
  },
  async listStops(routeId: string): Promise<PassStop[]> {
    if (isMockMode()) return delay(db.stops.filter((s) => s.route_id === routeId).sort((a, b) => a.position - b.position));
    const { data, error } = await sb.from('pass_route_stops').select('*').eq('route_id', routeId).order('position');
    sbErr(error);
    const stops = ((data || []) as PassStop[]).map((s) => ({ ...s, time_slot: String(s.time_slot).slice(0, 5) }));
    const ids = stops.map((s) => s.poi_id).filter(Boolean) as string[];
    if (ids.length) {
      const { data: pois } = await sb.from('pois').select('id,name').in('id', ids);
      const m = new Map((pois || []).map((p: { id: string; name: string }) => [p.id, p.name]));
      stops.forEach((s) => { s.poi_name = (m.get(s.poi_id || '') as string) || undefined; });
    }
    return stops;
  },
  /** How many passes were bought on this route (anything but pending/expired). Sold passes lock the stop structure. */
  async countSold(routeId: string): Promise<number> {
    if (isMockMode()) return delay(db.orders.filter((o) => o.route_id === routeId && ['paid', 'refunded'].includes(o.status)).length);
    const { count, error } = await sb.from('pass_orders').select('id', { count: 'exact', head: true }).eq('route_id', routeId).in('status', ['paid', 'refunded']);
    sbErr(error); return count ?? 0;
  },
  /**
   * Saves the route's content and stops. It never changes `status`: going live
   * is passApi.setRouteStatus (audited, enforced by the server).
   * Stops keep their id (redemptions point at them); positions are slots, so
   * the editor swaps content instead of renumbering.
   */
  async saveRoute(route: PassRoute, stops: PassStop[]): Promise<PassRoute> {
    if (!SLUG_RE.test(route.slug)) throw new Error('Slug: 3–80 lowercase letters, numbers and dashes');
    const { status: _s, id, ...fields } = route;
    if (isMockMode()) {
      const rid = id || `r-${uid()}`;
      if (db.routes.some((r) => r.slug === route.slug && r.id !== rid)) return fail('Slug already used');
      const prev = db.routes.find((r) => r.id === rid);
      const saved: PassRoute = { ...route, id: rid, status: prev?.status ?? 'draft' };
      const err = saved.status === 'live' ? goLiveError(saved, stops) : null;
      if (err) return fail(err);
      db.routes = [...db.routes.filter((r) => r.id !== rid), saved];
      const keep = stops.map((s, i) => ({ ...s, id: s.id || `s-${uid()}`, route_id: rid, position: i + 1 }));
      db.stops = [...db.stops.filter((s) => s.route_id !== rid), ...keep];
      logMock('route.save', 'pass_route', rid, { slug: route.slug });
      return delay(saved);
    }
    const q = id ? sb.from('pass_routes').update(fields).eq('id', id) : sb.from('pass_routes').insert({ ...fields, status: 'draft' });
    const { data, error } = await q.select().single();
    sbErr(error);
    const saved = data as PassRoute;
    const existing = await passApi.listStops(saved.id);
    const keepIds = new Set(stops.map((s) => s.id).filter(Boolean));
    for (const old of existing) {
      if (!keepIds.has(old.id)) { const del = await sb.from('pass_route_stops').delete().eq('id', old.id); sbErr(del.error); }
    }
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      const { poi_name, id: sid, route_id, ...rest } = s;
      const row = { ...rest, route_id: saved.id, position: i + 1 };
      const res = sid ? await sb.from('pass_route_stops').update(row).eq('id', sid) : await sb.from('pass_route_stops').insert(row);
      sbErr(res.error);
    }
    return saved;
  },
  /** Audited, and the server rejects a live route with the wrong stop count or money. */
  async setRouteStatus(routeId: string, status: RouteStatus): Promise<void> {
    if (isMockMode()) {
      const r = db.routes.find((x) => x.id === routeId);
      if (!r) return fail('no such route');
      if (status === 'live') { const err = goLiveError(r, db.stops.filter((s) => s.route_id === routeId)); if (err) return fail(err); }
      logMock('route.status', 'pass_route', routeId, { from: r.status, to: status });
      db.routes = db.routes.map((x) => (x.id === routeId ? { ...x, status } : x)); await delay(0); return;
    }
    const { error } = await sb.rpc('admin_set_route_status', { p_route_id: routeId, p_status: status }); sbErr(error);
  },
  /** Routes that use a venue as a stop (for the archive warning). Empty when the pass tables don't exist yet. */
  async routesUsingPoi(poiId: string): Promise<{ id: string; title: string; status: RouteStatus; sold: number }[]> {
    if (isMockMode()) {
      return delay(db.stops.filter((s) => s.poi_id === poiId).map((s) => db.routes.find((r) => r.id === s.route_id)).filter(Boolean)
        .map((r) => ({ id: r!.id, title: r!.title_en || r!.slug, status: r!.status, sold: db.orders.filter((o) => o.route_id === r!.id && ['paid', 'refunded'].includes(o.status)).length })));
    }
    const { data, error } = await sb.from('pass_route_stops').select('route_id, pass_routes(title_en, slug, status)').eq('poi_id', poiId);
    if (error) return []; // pass tables not deployed: nothing can depend on the venue yet
    const out = [];
    for (const row of (data || []) as { route_id: string; pass_routes: { title_en: string; slug: string; status: RouteStatus } | null }[]) {
      if (!row.pass_routes) continue;
      out.push({ id: row.route_id, title: row.pass_routes.title_en || row.pass_routes.slug, status: row.pass_routes.status, sold: await passApi.countSold(row.route_id).catch(() => 0) });
    }
    return out;
  },
  async searchPois(q: string, city?: string): Promise<PoiLite[]> {
    if (isMockMode()) return delay(MOCK_POIS.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()) && (!city || p.city === city)));
    let query = sb.from('pois').select('id,name,city').eq('is_active', true).order('name').limit(20);
    if (q.trim()) query = query.ilike('name', `%${q.trim().replace(/[%,]/g, '')}%`);
    if (city) query = query.ilike('city', `%${city}%`);
    const { data, error } = await query; sbErr(error); return data || [];
  },

  // -------- partners
  async listPartners(): Promise<Partner[]> {
    if (isMockMode()) return delay(db.partners);
    const { data, error } = await sb.from('partners').select('*').order('kind').order('name');
    sbErr(error); return data || [];
  },
  async getPayoutAccount(partnerId: string): Promise<PayoutAccount | null> {
    if (isMockMode()) return delay(db.accounts.find((a) => a.partner_id === partnerId) ?? null);
    const { data, error } = await sb.from('partner_payout_accounts').select('*').eq('partner_id', partnerId).maybeSingle();
    sbErr(error); return data;
  },
  async listPayoutAccounts(): Promise<PayoutAccount[]> {
    if (isMockMode()) return delay(db.accounts);
    const { data, error } = await sb.from('partner_payout_accounts').select('*');
    sbErr(error); return data || [];
  },
  async savePartner(p: Partner, account: Omit<PayoutAccount, 'partner_id'>): Promise<void> {
    const code = p.ref_code.trim().toLowerCase();
    if (!REF_RE.test(code)) throw new Error('Ref code: 3–40 lowercase letters, numbers and dashes');
    if (!(p.commission_bp >= 0 && p.commission_bp <= 5000)) throw new Error('Commission must be 0–50%');
    const row = { ...p, ref_code: code };
    const acct = { bank: account.bank?.trim() || null, account_name: account.account_name?.trim() || null, account_no: account.account_no?.trim() || null, tax_id: account.tax_id?.trim() || null };
    const hasAcct = Object.values(acct).some(Boolean);
    if (isMockMode()) {
      const id = row.id || `p-${uid()}`;
      if (db.partners.some((x) => x.ref_code === code && x.id !== id)) return fail('Ref code already used');
      const prev = db.partners.find((x) => x.id === id);
      if (prev && prev.commission_bp !== p.commission_bp) logMock('partner.commission', 'partner', id, { from: prev.commission_bp, to: p.commission_bp });
      db.partners = [...db.partners.filter((x) => x.id !== id), { ...row, id }];
      db.accounts = db.accounts.filter((a) => a.partner_id !== id);
      if (hasAcct) db.accounts.push({ partner_id: id, ...acct });
      return delay(undefined);
    }
    const { id, ...fields } = row;
    const res = id ? await sb.from('partners').update(fields).eq('id', id).select('id').single() : await sb.from('partners').insert(fields).select('id').single();
    sbErr(res.error);
    const pid = (res.data as { id: string }).id;
    if (hasAcct) { const a = await sb.from('partner_payout_accounts').upsert({ partner_id: pid, ...acct, updated_at: new Date().toISOString() }); sbErr(a.error); }
    else if (id) { const a = await sb.from('partner_payout_accounts').delete().eq('partner_id', pid); sbErr(a.error); }
  },

  // -------- orders
  async listOrders(search: string, status: OrderStatus | 'all', limit: number, offset: number): Promise<{ total: number; rows: OrderRow[] }> {
    if (isMockMode()) {
      const s = search.trim().toLowerCase();
      const all = db.orders.filter((o) => (status === 'all' || o.status === status)
        && (!s || o.buyer_email.toLowerCase().includes(s) || o.id === s || (o.ref_code || '') === s)).sort((a, b) => b.created_at.localeCompare(a.created_at));
      const rows = all.slice(offset, offset + limit).map((o) => {
        const slug = db.routes.find((r) => r.id === o.route_id)?.slug ?? '';
        return { ...o, route_slug: slug, redeemed_stops: db.redemptions.filter((r) => r.order_id === o.id && r.status === 'confirmed').length };
      });
      return delay({ total: all.length, rows });
    }
    const { data, error } = await sb.rpc('admin_pass_orders', { p_search: search.trim() || null, p_status: status === 'all' ? null : status, p_limit: limit, p_offset: offset });
    sbErr(error);
    return { total: Number(data?.total ?? 0), rows: (data?.rows || []) as OrderRow[] };
  },
  async listRedemptions(orderId: string): Promise<Redemption[]> {
    if (isMockMode()) return delay(db.redemptions.filter((r) => r.order_id === orderId));
    const { data, error } = await sb.from('pass_redemptions').select('order_id,stop_id,poi_id,status,redeemed_at').eq('order_id', orderId);
    sbErr(error); return data || [];
  },
  /** Refund through the pass-refund edge function (calls Stripe). Never retried: money. */
  async refundOrder(orderId: string, amountSatang: number | undefined, reason: string): Promise<{ refunded_satang: number; full: boolean }> {
    if (isMockMode()) {
      const o = db.orders.find((x) => x.id === orderId);
      if (!o || o.status !== 'paid') throw Object.assign(new Error('not_refundable'), { code: 'not_refundable' });
      if (reason.trim().length < 3) throw Object.assign(new Error('reason_required'), { code: 'reason_required' });
      const left = o.amount_satang - o.refunded_satang;
      const amt = amountSatang ?? left;
      if (!(amt > 0 && amt <= left)) throw Object.assign(new Error('bad_amount'), { code: 'bad_amount' });
      o.refunded_satang += amt;
      const full = o.refunded_satang >= o.amount_satang;
      if (full) o.status = 'refunded';
      logMock('order.refund', 'pass_order', orderId, { amount_satang: amt, reason });
      return delay({ refunded_satang: amt, full });
    }
    const res = await invokeFn<{ ok: boolean; refunded_satang: number; full: boolean }>('pass-refund', {
      body: { order_id: orderId, amount_satang: amountSatang, reason }, retries: 0,
    });
    return { refunded_satang: res.refunded_satang, full: res.full };
  },

  // -------- payouts
  async listRuns(): Promise<PayoutRun[]> {
    if (isMockMode()) return delay([...db.runs].sort((a, b) => b.period_start.localeCompare(a.period_start)));
    const { data, error } = await sb.from('payout_runs').select('*').order('period_start', { ascending: false }).limit(100);
    sbErr(error); return data || [];
  },
  async listLines(runId: string): Promise<PayoutLine[]> {
    if (isMockMode()) return delay(db.lines.filter((l) => l.payout_run_id === runId));
    const { data, error } = await sb.from('payout_lines').select('*').eq('payout_run_id', runId).order('payee_id').order('id');
    sbErr(error); return data || [];
  },
  async poiNames(ids: string[]): Promise<Record<string, string>> {
    if (!ids.length) return {};
    if (isMockMode()) return Object.fromEntries(MOCK_POIS.filter((p) => ids.includes(p.id)).map((p) => [p.id, p.name]));
    const { data } = await sb.from('pois').select('id,name').in('id', ids);
    return Object.fromEntries((data || []).map((p: { id: string; name: string }) => [p.id, p.name]));
  },
  async buildRun(kind: PayeeKind, start: string, end: string): Promise<BuildResult> {
    if (end < start) throw new Error('Period end is before its start');
    if (isMockMode()) {
      let run = db.runs.find((r) => r.payee_kind === kind && r.period_start === start && r.period_end === end);
      if (!run) { run = { id: `run-${uid()}`, payee_kind: kind, period_start: start, period_end: end, status: 'draft', paid_at: null, paid_ref: null, created_at: new Date().toISOString() }; db.runs.push(run); }
      if (run.status !== 'draft') throw new Error(`this run is ${run.status} and can no longer change`);
      const have = new Set(db.lines.filter((l) => l.payout_run_id === run!.id).map((l) => `${l.payee_id}|${l.order_id}|${l.stop_id ?? ''}`));
      const add = (l: Omit<PayoutLine, 'id' | 'payout_run_id' | 'payee_kind'>) => {
        const k = `${l.payee_id}|${l.order_id}|${l.stop_id ?? ''}`; if (have.has(k)) return;
        db.lines.push({ id: lineSeq++, payout_run_id: run!.id, payee_kind: kind, ...l });
      };
      if (kind === 'merchant') {
        for (const r of db.redemptions) {
          const o = db.orders.find((x) => x.id === r.order_id); const st = db.stops.find((s) => s.id === r.stop_id);
          const d = dateInBkk(r.redeemed_at);
          if (r.status === 'confirmed' && o && st && d >= start && d <= end) add({ payee_id: r.poi_id, order_id: o.id, stop_id: st.id, amount_satang: st.merchant_budget_satang, wht_satang: 0, vat_satang: 0 });
        }
      } else {
        for (const o of db.orders) {
          const p = db.partners.find((x) => x.id === o.partner_id);
          if (o.status === 'paid' && p && o.partner_commission_satang > 0 && o.paid_at && dateInBkk(o.paid_at) >= start && dateInBkk(o.paid_at) <= end)
            add({ payee_id: p.id, order_id: o.id, stop_id: null, amount_satang: o.partner_commission_satang, wht_satang: p.is_juristic ? Math.round(o.partner_commission_satang * 0.03) : 0, vat_satang: 0 });
        }
      }
      const mine = db.lines.filter((l) => l.payout_run_id === run!.id);
      logMock('payout.build', 'payout_run', run.id, { payee_kind: kind, start, end });
      return delay({ run_id: run.id, lines: mine.length, gross_satang: mine.reduce((s, l) => s + l.amount_satang, 0), wht_satang: mine.reduce((s, l) => s + l.wht_satang, 0) });
    }
    const { data, error } = await sb.rpc('admin_payout_build', { p_payee_kind: kind, p_start: start, p_end: end });
    sbErr(error); return data as BuildResult;
  },
  async setRunStatus(run: PayoutRun, status: RunStatus, paidRef?: string): Promise<void> {
    if (isMockMode()) {
      const ok = (run.status === 'draft' && status === 'locked') || (run.status === 'locked' && (status === 'draft' || status === 'paid'));
      if (!ok) return fail(`cannot go from ${run.status} to ${status}`);
      if (status === 'paid' && !paidRef?.trim()) return fail('a payment reference is required');
      const r = db.runs.find((x) => x.id === run.id)!;
      r.status = status; if (status === 'paid') { r.paid_at = new Date().toISOString(); r.paid_ref = paidRef!.trim(); }
      logMock('payout.status', 'payout_run', run.id, { from: run.status, to: status, ref: paidRef }); await delay(0); return;
    }
    const { error } = await sb.rpc('admin_payout_set_status', { p_run_id: run.id, p_status: status, p_paid_ref: paidRef ?? null }); sbErr(error);
  },

  // -------- audit trail (admin_actions)
  async audit(kind: string, id: string): Promise<AuditRow[]> {
    if (isMockMode()) return delay(db.audit.filter((a) => a.target_kind === kind && a.target_id === id));
    const { data, error } = await sb.from('admin_actions').select('*').eq('target_kind', kind).eq('target_id', id).order('created_at', { ascending: false }).limit(50);
    sbErr(error); return data || [];
  },
};
