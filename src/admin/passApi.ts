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
export interface Redemption { id: string; order_id: string; stop_id: string; poi_id: string; status: 'confirmed' | 'voided'; redeemed_at: string; manual?: boolean; note?: string | null; void_reason?: string | null }
export interface PayoutRun {
  id: string; payee_kind: PayeeKind; period_start: string; period_end: string; status: RunStatus;
  paid_at: string | null; paid_ref: string | null; created_at: string;
}
export interface PayoutLine {
  id: number; payout_run_id: string; payee_kind: PayeeKind; payee_id: string; order_id: string; stop_id: string | null;
  amount_satang: number; wht_satang: number; vat_satang: number;
  kind: 'earning' | 'clawback';          // clawbacks are negative lines
}
export interface PayeeTotal {
  payee_id: string; name: string | null; lines: number; gross_satang: number; wht_satang: number; net_satang: number;
  bank: string | null; account_name: string | null; account_no: string | null; tax_id: string | null;
}
export type TaxMode = 'individual' | 'company';
export interface PassSettings { seller_tax_mode: TaxMode; sales_open: boolean | null }   // null: the sales-gate migration isn't applied
export interface PassKpis {
  soldToday: number; sold7: number; revenue7Satang: number; redeemedStops: number; totalStops: number;
  breakageStops: number; breakageSatang: number; unpaidRuns: number;
}
export interface BuildResult { run_id: string; lines: number; gross_satang: number; wht_satang: number }
export interface AuditRow { id: number; actor: string | null; action: string; target_kind: string | null; target_id: string | null; detail: Record<string, unknown>; created_at: string }
export interface PoiLite { id: string; name: string; city: string }
export interface GuestNote { id: string; order_id: string; stop_id: string; poi_id: string; venue: string; body: string; status: 'visible' | 'hidden'; created_at: string }
export interface BreakageRow { route_id: string; route_title: string; month: string; passes: number; stops_paid: number; stops_unredeemed: number; unredeemed_satang: number }
export interface PartnerSalesRow {
  partner_id: string; name: string; kind: PartnerKind; commission_bp: number; orders: number; gross_satang: number; refunded_satang: number;
  commission_satang: number; clawback_satang: number; paid_satang: number; wht_satang: number; payable_satang: number;
}
export interface LateRedemption {
  id: string; order_id: string; stop_id: string; poi_id: string; venue: string | null; buyer_email: string; redeemed_at: string; expires_at: string | null;
  merchant_budget_satang: number; manual: boolean; after_expiry: boolean; closed_start: string | null; closed_end: string | null;
}

const FLAG = 'routte_admin_pass_mock';
// Sample data exists for development and demos only: never available in a production build
// unless the build was made with VITE_ADMIN_PASS_MOCK=1.
export const MOCK_ALLOWED: boolean = import.meta.env.DEV || import.meta.env.VITE_ADMIN_PASS_MOCK === '1';
export const isMockMode = (): boolean => {
  if (!MOCK_ALLOWED) return false;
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

// ------------------------------------------------------------- full-channel P&L
export const CHANNELS: { key: string; label: string; commissionBp: number }[] = [
  { key: 'direct', label: 'Direct (no partner)', commissionBp: 0 },
  { key: 'hotel', label: 'Hotel', commissionBp: 1500 },
  { key: 'creator-low', label: 'Creator (default)', commissionBp: 500 },
  { key: 'creator-high', label: 'Creator (own link)', commissionBp: 1500 },
  { key: 'ota', label: 'OTA', commissionBp: 2000 },
];
export interface ChannelPnl { key: string; label: string; commissionBp: number; priceSatang: number; merchantSatang: number; commissionSatang: number; feeSatang: number; marginSatang: number; marginPct: number }
/** One line per sales channel: price − merchant budget − channel commission − card fee = Routte margin. */
export const channelPnl = (priceSatang: number, merchantSatang: number, feeBp: number, feeFixedSatang: number): ChannelPnl[] =>
  CHANNELS.map((c) => {
    const commissionSatang = Math.round((priceSatang * c.commissionBp) / 10000);
    const feeSatang = priceSatang > 0 ? Math.round((priceSatang * feeBp) / 10000) + feeFixedSatang : 0;
    const marginSatang = priceSatang - merchantSatang - commissionSatang - feeSatang;
    return { ...c, priceSatang, merchantSatang, commissionSatang, feeSatang, marginSatang, marginPct: priceSatang > 0 ? Math.round((marginSatang / priceSatang) * 1000) / 10 : 0 };
  });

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
    { id: 'x1', order_id: 'o1', stop_id: 's1', poi_id: 'poi-1', status: 'confirmed', redeemed_at: ago(2) },
    { id: 'x2', order_id: 'o1', stop_id: 's2', poi_id: 'poi-2', status: 'confirmed', redeemed_at: ago(2) },
    { id: 'x3', order_id: 'o2', stop_id: 's1', poi_id: 'poi-1', status: 'confirmed', redeemed_at: ago(1) },
  ] as Redemption[],
  runs: [] as PayoutRun[],
  lines: [] as PayoutLine[],
  clawbacks: [] as { id: number; payee_kind: PayeeKind; payee_id: string; order_id: string; stop_id: string | null; amount_satang: number; wht_satang: number; applied: boolean }[],
  taxMode: 'individual' as TaxMode,
  salesOpen: false,
  notes: [
    { id: 'n1', order_id: 'o1', stop_id: 's1', poi_id: 'poi-1', venue: 'Sino House Café', body: 'The owner told us about the old rice mill. Lovely.', status: 'visible', created_at: ago(2) },
    { id: 'n2', order_id: 'o1', stop_id: 's2', poi_id: 'poi-2', venue: 'Thalang Road Noodles', body: 'Call me on 08x-xxx-xxxx for a private tour', status: 'visible', created_at: ago(2) },
    { id: 'n3', order_id: 'o2', stop_id: 's1', poi_id: 'poi-1', venue: 'Sino House Café', body: 'Great coffee.', status: 'visible', created_at: ago(1) },
  ] as GuestNote[],
  audit: [] as AuditRow[],
};
let lineSeq = 1; let auditSeq = 1; let clawSeq = 1;
// Mirror of _pass_apply_refund_clawback: commission shrinks with the refund; a built line is fixed (draft) or clawed back.
const mockClawbackPartner = (o: OrderRow & { partner_id: string | null }) => {
  const p = db.partners.find((x) => x.id === o.partner_id); if (!p) return;
  const nw = Math.round((o.amount_satang - Math.min(o.refunded_satang, o.amount_satang)) * p.commission_bp / 10000);
  const old = o.partner_commission_satang; if (nw >= old) return;
  o.partner_commission_satang = nw;
  const ln = db.lines.find((l) => l.kind === 'earning' && l.payee_kind === 'partner' && l.order_id === o.id); if (!ln) return;
  const run = db.runs.find((r) => r.id === ln.payout_run_id);
  if (run?.status === 'draft') { if (nw === 0) db.lines = db.lines.filter((l) => l !== ln); else ln.amount_satang = nw; return; }
  const clawed = db.clawbacks.filter((c) => c.payee_kind === 'partner' && c.order_id === o.id).reduce((n, c) => n + c.amount_satang, 0);
  const delta = ln.amount_satang - clawed - nw;
  if (delta > 0) db.clawbacks.push({ id: clawSeq++, payee_kind: 'partner', payee_id: p.id, order_id: o.id, stop_id: null, amount_satang: delta, wht_satang: 0, applied: false });
};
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
   * Saves the route and its stops in ONE transaction (admin_save_route). It never changes `status`: going live is
   * passApi.setRouteStatus (audited, enforced by the server). Stops keep their id (redemptions point at them);
   * positions are slots, so the editor swaps content instead of renumbering. Once passes are sold the server
   * refuses changes to venues, slots, order and money ('route_locked').
   */
  async saveRoute(route: PassRoute, stops: PassStop[]): Promise<PassRoute> {
    if (!SLUG_RE.test(route.slug)) throw new Error('Slug: 3–80 lowercase letters, numbers and dashes');
    const rows = stops.map((s, i) => { const { poi_name, ...rest } = s; return { ...rest, position: i + 1 }; });
    if (isMockMode()) {
      const rid = route.id || `r-${uid()}`;
      if (db.routes.some((r) => r.slug === route.slug && r.id !== rid)) return fail('Slug already used');
      const prev = db.routes.find((r) => r.id === rid);
      if (prev && db.orders.some((o) => o.route_id === rid && ['paid', 'refunded'].includes(o.status))) {
        const before = db.stops.filter((s) => s.route_id === rid);
        const frozen = prev.kind !== route.kind || prev.price_satang !== route.price_satang || prev.store_value_satang !== route.store_value_satang
          || before.length !== stops.length || stops.some((s, i) => !before.some((x) => x.id === s.id && x.position === i + 1 && x.poi_id === s.poi_id
            && x.time_slot === s.time_slot && x.store_value_satang === s.store_value_satang && x.merchant_budget_satang === s.merchant_budget_satang));
        if (frozen) return fail('route_locked');
      }
      const saved: PassRoute = { ...route, id: rid, status: prev?.status ?? 'draft' };
      const err = saved.status === 'live' ? goLiveError(saved, stops) : null;
      if (err) return fail(err);
      db.routes = [...db.routes.filter((r) => r.id !== rid), saved];
      const keep = stops.map((s, i) => ({ ...s, id: s.id || `s-${uid()}`, route_id: rid, position: i + 1 }));
      db.stops = [...db.stops.filter((s) => s.route_id !== rid), ...keep];
      logMock('route.save', 'pass_route', rid, { slug: route.slug });
      return delay(saved);
    }
    const { status: _s, ...fields } = route;
    const { data, error } = await sb.rpc('admin_save_route', { p_route: fields, p_stops: rows });
    sbErr(error);
    return data as PassRoute;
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
    const { data, error } = await sb.from('pass_redemptions').select('id,order_id,stop_id,poi_id,status,redeemed_at,manual,note,void_reason').eq('order_id', orderId);
    sbErr(error); return data || [];
  },
  /** Refund through the pass-refund edge function (calls Stripe). Never retried: money. */
  /** `refundedTotalSatang` is the cumulative amount refunded on the order (what the server reports), not this refund alone. */
  async refundOrder(orderId: string, amountSatang: number | undefined, reason: string): Promise<{ refundedTotalSatang: number; full: boolean }> {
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
      mockClawbackPartner(o as OrderRow & { partner_id: string | null });
      logMock('order.refund', 'pass_order', orderId, { amount_satang: amt, reason });
      return delay({ refundedTotalSatang: o.refunded_satang, full });
    }
    const res = await invokeFn<{ ok: boolean; refunded_satang: number; full: boolean }>('pass-refund', {
      body: { order_id: orderId, amount_satang: amountSatang, reason }, retries: 0,
    });
    return { refundedTotalSatang: res.refunded_satang, full: res.full };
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
      // An earning is built once across ALL runs (the server's unique index), never again in a later period.
      const have = new Set(db.lines.filter((l) => l.kind === 'earning' && l.payee_kind === kind).map((l) => `${l.payee_id}|${l.order_id}|${l.stop_id ?? ''}`));
      const add = (l: Omit<PayoutLine, 'id' | 'payout_run_id' | 'payee_kind'>) => {
        const k = `${l.payee_id}|${l.order_id}|${l.stop_id ?? ''}`; if (have.has(k)) return;
        db.lines.push({ id: lineSeq++, payout_run_id: run!.id, payee_kind: kind, ...l });
      };
      if (kind === 'merchant') {
        for (const r of db.redemptions) {
          const o = db.orders.find((x) => x.id === r.order_id); const st = db.stops.find((s) => s.id === r.stop_id);
          const d = dateInBkk(r.redeemed_at);
          if (r.status === 'confirmed' && o && st && d >= start && d <= end) add({ payee_id: r.poi_id, order_id: o.id, stop_id: st.id, amount_satang: st.merchant_budget_satang, wht_satang: 0, vat_satang: 0, kind: 'earning' });
        }
      } else {
        for (const o of db.orders) {
          const p = db.partners.find((x) => x.id === o.partner_id);
          if (o.status === 'paid' && p && o.partner_commission_satang > 0 && o.paid_at && dateInBkk(o.paid_at) >= start && dateInBkk(o.paid_at) <= end)
            add({ payee_id: p.id, order_id: o.id, stop_id: null, amount_satang: o.partner_commission_satang, wht_satang: db.taxMode === 'company' && p.is_juristic ? Math.round(o.partner_commission_satang * 0.03) : 0, vat_satang: 0, kind: 'earning' });
        }
      }
      for (const c of db.clawbacks.filter((x) => !x.applied && x.payee_kind === kind)) {
        db.lines.push({ id: lineSeq++, payout_run_id: run.id, payee_kind: kind, payee_id: c.payee_id, order_id: c.order_id, stop_id: c.stop_id,
          amount_satang: -c.amount_satang, wht_satang: -c.wht_satang, vat_satang: 0, kind: 'clawback' });
        c.applied = true;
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

  async payoutTotals(runId: string): Promise<PayeeTotal[]> {
    if (isMockMode()) {
      const run = db.runs.find((r) => r.id === runId); const by = new Map<string, PayeeTotal>();
      for (const l of db.lines.filter((x) => x.payout_run_id === runId)) {
        const name = run?.payee_kind === 'partner' ? db.partners.find((p) => p.id === l.payee_id)?.name ?? null : MOCK_POIS.find((p) => p.id === l.payee_id)?.name ?? null;
        const a = run?.payee_kind === 'partner' ? db.accounts.find((x) => x.partner_id === l.payee_id) : undefined;
        const t = by.get(l.payee_id) ?? { payee_id: l.payee_id, name, lines: 0, gross_satang: 0, wht_satang: 0, net_satang: 0, bank: a?.bank ?? null, account_name: a?.account_name ?? null, account_no: a?.account_no ?? null, tax_id: a?.tax_id ?? null };
        t.lines += 1; t.gross_satang += l.amount_satang; t.wht_satang += l.wht_satang; t.net_satang += l.amount_satang - l.wht_satang; by.set(l.payee_id, t);
      }
      return delay([...by.values()].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')));
    }
    const { data, error } = await sb.rpc('admin_payout_totals', { p_run_id: runId }); sbErr(error);
    return (data || []) as PayeeTotal[];
  },

  // -------- settings
  async getTaxMode(): Promise<TaxMode> {
    if (isMockMode()) return delay(db.taxMode);
    const { data, error } = await sb.rpc('admin_get_pass_settings'); sbErr(error);
    return (data?.seller_tax_mode === 'company' ? 'company' : 'individual') as TaxMode;
  },
  async getSettings(): Promise<PassSettings> {
    if (isMockMode()) return delay({ seller_tax_mode: db.taxMode, sales_open: db.salesOpen });
    const { data, error } = await sb.rpc('admin_get_pass_settings'); sbErr(error);
    return { seller_tax_mode: data?.seller_tax_mode === 'company' ? 'company' : 'individual', sales_open: typeof data?.sales_open === 'boolean' ? data.sales_open : null };
  },
  async setSalesOpen(open: boolean): Promise<void> {
    if (isMockMode()) { logMock('settings.sales_open', 'pass_settings', 'sales_open', { from: String(db.salesOpen), to: String(open) }); db.salesOpen = open; await delay(0); return; }
    const { error } = await sb.rpc('admin_set_sales_open', { p_open: open }); sbErr(error);
  },
  async setTaxMode(mode: TaxMode): Promise<void> {
    if (isMockMode()) { logMock('settings.tax_mode', 'pass_settings', 'seller_tax_mode', { from: db.taxMode, to: mode }); db.taxMode = mode; await delay(0); return; }
    const { error } = await sb.rpc('admin_set_seller_tax_mode', { p_mode: mode }); sbErr(error);
  },

  // -------- corrections
  async voidRedemption(id: string, reason: string): Promise<{ payout: string }> {
    if (reason.trim().length < 3) throw new Error('reason_required');
    if (isMockMode()) {
      const x = db.redemptions.find((r) => r.id === id); if (!x || x.status === 'voided') return fail('already_voided');
      x.status = 'voided'; x.void_reason = reason.trim();
      let payout = 'none';
      const ln = db.lines.find((l) => l.kind === 'earning' && l.payee_kind === 'merchant' && l.payee_id === x.poi_id && l.order_id === x.order_id && l.stop_id === x.stop_id);
      if (ln) {
        const run = db.runs.find((r) => r.id === ln.payout_run_id);
        if (run?.status === 'draft') { db.lines = db.lines.filter((l) => l !== ln); payout = 'line_removed'; }
        else { db.clawbacks.push({ id: clawSeq++, payee_kind: 'merchant', payee_id: x.poi_id, order_id: x.order_id, stop_id: x.stop_id, amount_satang: ln.amount_satang, wht_satang: 0, applied: false }); payout = 'clawback_queued'; }
      }
      logMock('redemption.void', 'pass_order', x.order_id, { redemption_id: id, reason: reason.trim(), payout });
      return delay({ payout });
    }
    const { data, error } = await sb.rpc('admin_pass_void_redemption', { p_redemption_id: id, p_reason: reason.trim() }); sbErr(error);
    return { payout: String(data?.payout ?? 'none') };
  },
  async manualRedeem(orderId: string, stopId: string, reason: string): Promise<{ payout: string }> {
    if (reason.trim().length < 3) throw new Error('reason_required');
    if (isMockMode()) {
      const o = db.orders.find((x) => x.id === orderId); const st = db.stops.find((s) => s.id === stopId);
      if (!o || o.status !== 'paid') return fail('not_redeemable'); if (!st) return fail('wrong_stop');
      const ex = db.redemptions.find((r) => r.order_id === orderId && r.stop_id === stopId);
      if (ex?.status === 'confirmed') return fail('already_redeemed');
      if (ex) { ex.status = 'confirmed'; ex.manual = true; ex.note = reason.trim(); ex.redeemed_at = new Date().toISOString(); }
      else db.redemptions.push({ id: `x-${uid()}`, order_id: orderId, stop_id: stopId, poi_id: st.poi_id!, status: 'confirmed', redeemed_at: new Date().toISOString(), manual: true, note: reason.trim() });
      logMock('redemption.manual', 'pass_order', orderId, { stop_id: stopId, reason: reason.trim(), payout: 'ok' });
      return delay({ payout: 'ok' });
    }
    const { data, error } = await sb.rpc('admin_pass_manual_redeem', { p_order_id: orderId, p_stop_id: stopId, p_reason: reason.trim() }); sbErr(error);
    return { payout: String(data?.payout ?? 'ok') };
  },
  async resendLink(orderId: string): Promise<void> {
    if (isMockMode()) { logMock('order.resend_link', 'pass_order', orderId); await delay(0); return; }
    const { error } = await sb.rpc('admin_pass_resend_link', { p_order_id: orderId }); sbErr(error);
  },

  // -------- Today
  async kpis(): Promise<PassKpis> {
    const today = dateInBkk(new Date().toISOString()); const weekAgo = Date.now() - 7 * 86400000;
    if (isMockMode()) {
      const paid = db.orders.filter((o) => o.status === 'paid' && o.paid_at);
      const stopsOf = (rid: string) => db.stops.filter((s) => s.route_id === rid).length;
      const ids = new Set(paid.map((o) => o.id));
      return delay({
        soldToday: paid.filter((o) => dateInBkk(o.paid_at!) === today).length,
        sold7: paid.filter((o) => new Date(o.paid_at!).getTime() >= weekAgo).length,
        revenue7Satang: paid.filter((o) => new Date(o.paid_at!).getTime() >= weekAgo).reduce((n, o) => n + o.amount_satang, 0),
        redeemedStops: db.redemptions.filter((r) => r.status === 'confirmed' && ids.has(r.order_id)).length,
        totalStops: paid.reduce((n, o) => n + stopsOf(o.route_id), 0),
        breakageStops: 0, breakageSatang: 0, unpaidRuns: db.runs.filter((r) => r.status !== 'paid').length,
      });
    }
    const [orders, stops, reds, breakage, runs] = await Promise.all([
      sb.from('pass_orders').select('id,route_id,paid_at,amount_satang').eq('status', 'paid').limit(5000),
      sb.from('pass_route_stops').select('route_id'),
      sb.from('pass_redemptions').select('order_id').eq('status', 'confirmed').limit(20000),
      sb.from('pass_breakage').select('merchant_budget_satang').limit(20000),
      sb.from('payout_runs').select('id', { count: 'exact', head: true }).neq('status', 'paid'),
    ]);
    for (const r of [orders, stops, reds, breakage, runs]) sbErr(r.error);
    const paid = (orders.data || []) as { id: string; route_id: string; paid_at: string | null; amount_satang: number }[];
    const perRoute = new Map<string, number>();
    for (const s of (stops.data || []) as { route_id: string }[]) perRoute.set(s.route_id, (perRoute.get(s.route_id) || 0) + 1);
    const ids = new Set(paid.map((o) => o.id));
    const week = paid.filter((o) => o.paid_at && new Date(o.paid_at).getTime() >= weekAgo);
    const br = (breakage.data || []) as { merchant_budget_satang: number }[];
    return {
      soldToday: paid.filter((o) => o.paid_at && dateInBkk(o.paid_at) === today).length,
      sold7: week.length, revenue7Satang: week.reduce((n, o) => n + Number(o.amount_satang), 0),
      redeemedStops: ((reds.data || []) as { order_id: string }[]).filter((r) => ids.has(r.order_id)).length,
      totalStops: paid.reduce((n, o) => n + (perRoute.get(o.route_id) || 0), 0),
      breakageStops: br.length, breakageSatang: br.reduce((n, r) => n + Number(r.merchant_budget_satang), 0),
      unpaidRuns: runs.count ?? 0,
    };
  },

  // -------- guestbook
  async listNotes(status: 'visible' | 'hidden' | 'all', limit: number): Promise<{ total: number; rows: GuestNote[] }> {
    if (isMockMode()) {
      const all = db.notes.filter((n) => status === 'all' || n.status === status).sort((a, b) => b.created_at.localeCompare(a.created_at));
      return delay({ total: all.length, rows: all.slice(0, limit) });
    }
    let q = sb.from('guestbook_notes').select('id,order_id,stop_id,poi_id,body,status,created_at,pois(name)', { count: 'exact' }).order('created_at', { ascending: false }).limit(limit);
    if (status !== 'all') q = q.eq('status', status);
    const { data, error, count } = await q; sbErr(error);
    return { total: count ?? 0, rows: ((data || []) as (GuestNote & { pois: { name: string } | null })[]).map((n) => ({ ...n, venue: n.pois?.name ?? n.poi_id.slice(0, 8) })) };
  },
  async setNoteStatus(id: string, status: 'visible' | 'hidden', reason?: string): Promise<void> {
    if (status === 'hidden' && (reason?.trim().length ?? 0) < 3) throw new Error('reason_required');
    if (isMockMode()) {
      const n = db.notes.find((x) => x.id === id); if (!n) return fail('not_found');
      n.status = status; logMock(status === 'hidden' ? 'guestbook.hide' : 'guestbook.show', 'guestbook_note', id, { reason: reason?.trim() ?? '' }); await delay(0); return;
    }
    const { error } = await sb.rpc('admin_guestbook_set_status', { p_note_id: id, p_status: status, p_reason: reason?.trim() || null }); sbErr(error);
  },

  // -------- reports
  async breakageReport(from: string, to: string): Promise<BreakageRow[]> {
    if (isMockMode()) {
      const by = new Map<string, BreakageRow>();
      for (const o of db.orders) {
        if (o.status !== 'paid' || !o.expires_at || new Date(o.expires_at).getTime() >= Date.now()) continue;
        const day = dateInBkk(o.expires_at); if (day < from || day > to) continue;
        const r = db.routes.find((x) => x.id === o.route_id)!; const stops = db.stops.filter((s) => s.route_id === r.id);
        const lost = stops.filter((s) => !db.redemptions.some((x) => x.order_id === o.id && x.stop_id === s.id && x.status === 'confirmed'));
        const month = `${day.slice(0, 7)}-01`; const k = `${r.id}|${month}`;
        const row = by.get(k) ?? { route_id: r.id, route_title: r.title_en || r.slug, month, passes: 0, stops_paid: 0, stops_unredeemed: 0, unredeemed_satang: 0 };
        row.passes += 1; row.stops_paid += stops.length; row.stops_unredeemed += lost.length; row.unredeemed_satang += lost.reduce((n, s) => n + s.merchant_budget_satang, 0);
        by.set(k, row);
      }
      return delay([...by.values()].sort((a, b) => b.month.localeCompare(a.month)));
    }
    const { data, error } = await sb.rpc('admin_breakage_report', { p_from: from, p_to: to }); sbErr(error); return (data || []) as BreakageRow[];
  },
  async partnerSalesReport(from: string, to: string): Promise<PartnerSalesRow[]> {
    if (isMockMode()) {
      const rows: PartnerSalesRow[] = [];
      for (const p of db.partners) {
        const sold = db.orders.filter((o) => o.partner_id === p.id && ['paid', 'refunded'].includes(o.status) && o.paid_at && dateInBkk(o.paid_at) >= from && dateInBkk(o.paid_at) <= to);
        if (!sold.length) continue;
        const ids = new Set(sold.map((o) => o.id));
        const paidLines = db.lines.filter((l) => l.payee_id === p.id && l.payee_kind === 'partner' && ids.has(l.order_id) && db.runs.find((r) => r.id === l.payout_run_id)?.status === 'paid');
        const commission = sold.reduce((n, o) => n + o.partner_commission_satang, 0);
        const paid = paidLines.reduce((n, l) => n + l.amount_satang, 0);
        rows.push({ partner_id: p.id, name: p.name, kind: p.kind, commission_bp: p.commission_bp, orders: sold.length,
          gross_satang: sold.reduce((n, o) => n + o.amount_satang, 0), refunded_satang: sold.reduce((n, o) => n + o.refunded_satang, 0), commission_satang: commission,
          clawback_satang: db.clawbacks.filter((c) => c.payee_id === p.id && ids.has(c.order_id)).reduce((n, c) => n + c.amount_satang, 0),
          paid_satang: paid, wht_satang: paidLines.reduce((n, l) => n + l.wht_satang, 0), payable_satang: commission - paid });
      }
      return delay(rows.sort((a, b) => b.gross_satang - a.gross_satang));
    }
    const { data, error } = await sb.rpc('admin_partner_sales_report', { p_from: from, p_to: to }); sbErr(error); return (data || []) as PartnerSalesRow[];
  },
  async lateRedemptions(): Promise<LateRedemption[]> {
    if (isMockMode()) {
      const rows: LateRedemption[] = [];
      for (const x of db.redemptions) {
        if (x.status !== 'confirmed') continue;
        const o = db.orders.find((y) => y.id === x.order_id)!; const st = db.stops.find((s) => s.id === x.stop_id)!;
        const day = dateInBkk(x.redeemed_at);
        const closed = db.runs.find((r) => r.payee_kind === 'merchant' && r.status !== 'draft' && day >= r.period_start && day <= r.period_end
          && !db.lines.some((l) => l.kind === 'earning' && l.payee_kind === 'merchant' && l.order_id === x.order_id && l.stop_id === x.stop_id));
        const after = !!o.expires_at && x.redeemed_at > o.expires_at;
        if (!after && !closed) continue;
        rows.push({ id: x.id, order_id: x.order_id, stop_id: x.stop_id, poi_id: x.poi_id, venue: MOCK_POIS.find((p) => p.id === x.poi_id)?.name ?? null, buyer_email: o.buyer_email,
          redeemed_at: x.redeemed_at, expires_at: o.expires_at, merchant_budget_satang: st.merchant_budget_satang, manual: !!x.manual, after_expiry: after,
          closed_start: closed?.period_start ?? null, closed_end: closed?.period_end ?? null });
      }
      return delay(rows.sort((a, b) => b.redeemed_at.localeCompare(a.redeemed_at)));
    }
    const { data, error } = await sb.rpc('admin_late_redemptions', { p_limit: 200 }); sbErr(error); return (data || []) as LateRedemption[];
  },

  // -------- audit trail (admin_actions)
  async audit(kind: string, id: string): Promise<AuditRow[]> {
    if (isMockMode()) return delay(db.audit.filter((a) => a.target_kind === kind && a.target_id === id));
    const { data, error } = await sb.from('admin_actions').select('*').eq('target_kind', kind).eq('target_id', id).order('created_at', { ascending: false }).limit(50);
    sbErr(error); return data || [];
  },
};
