// Data layer for the Route Pass admin screens (direction-v9 "Data contract").
//
// Every screen reads and writes through this one module. Two backends:
//   - live: Supabase tables/functions from the contract
//   - mock: an in-memory store seeded with a Phuket Old Town example, so the
//     screens can be built and clicked through before the migration lands.
// Mock is on when VITE_ADMIN_PASS_MOCK=1, or when localStorage
// `routte_admin_pass_mock` is "1" (toggle with setMockMode()).
//
// Assumed names the contract leaves open (adjust here in one place):
//   rpc admin_pass_orders(p_q, p_status, p_limit)   -> rows of pass_orders
//   rpc admin_pass_refund(p_order_id)               -> void
//   rpc admin_payout_run(p_period)                  -> void (fills payout_lines)
import { supabase } from '@/integrations/supabase/client';

export type Vibe = 'slow_architectural' | 'heritage_local' | 'craft_zero_proof';
export type RouteKind = 'full' | 'half';
export type RouteStatus = 'draft' | 'live' | 'paused';
export type PartnerKind = 'hotel' | 'creator' | 'ota';
export type OrderStatus = 'pending' | 'paid' | 'refunded' | 'cancelled';

export const VIBES: { value: Vibe; label: string }[] = [
  { value: 'slow_architectural', label: 'Slow & architectural' },
  { value: 'heritage_local', label: 'Heritage & local' },
  { value: 'craft_zero_proof', label: 'Craft & zero-proof' },
];

export interface PassRoute {
  id: string; slug: string; city: string; area: string; vibe: Vibe;
  title_th: string; title_en: string; blurb_th: string; blurb_en: string;
  price_thb: number; store_value_thb: number; kind: RouteKind; status: RouteStatus;
  curator_partner_id: string | null;
}
export interface PassStop {
  route_id: string; position: number; poi_id: string | null; poi_name?: string;
  time_slot: string; title_th: string; title_en: string; menu_th: string; menu_en: string;
  store_value_thb: number; merchant_budget_thb: number; story_th: string; story_en: string;
  audio_url: string | null;
}
export interface Partner {
  id: string; kind: PartnerKind; name: string; ref_code: string; commission_pct: number;
  contact_email: string | null; payout_details: Record<string, unknown>; active: boolean;
}
export interface PassOrder {
  id: string; route_id: string; buyer_email: string; buyer_name: string | null; locale: string;
  amount_thb: number; partner_id: string | null; ref_code: string | null; status: OrderStatus;
  stripe_session_id: string | null; valid_from: string | null; expires_at: string | null; created_at: string;
}
export interface Redemption { order_id: string; stop_id: string; poi_id: string; redeemed_at: string }
export interface PayoutLine {
  payee_kind: 'merchant' | 'partner'; payee_id: string; order_id: string; stop_id: string | null;
  amount_thb: number; wht_thb: number; period: string; paid_at: string | null;
}
export interface PoiLite { id: string; name: string; city: string }

const FLAG = 'routte_admin_pass_mock';
export const isMockMode = (): boolean => {
  if (import.meta.env.VITE_ADMIN_PASS_MOCK === '1') return true;
  try { return localStorage.getItem(FLAG) === '1'; } catch { return false; }
};
export const setMockMode = (on: boolean) => {
  try { localStorage.setItem(FLAG, on ? '1' : '0'); } catch { /* ignore */ }
};

// Stop budget rule from the unit model: merchants get ฿720 of a ฿1,290 pass.
export const BUDGET_RATIO = 720 / 1290;
export const budgetCap = (price: number) => Math.floor(price * BUDGET_RATIO);

export interface RouteTotals {
  stops: number; expectedStops: number; storeValue: number; budget: number; cap: number;
  margin: number; overBudget: boolean; complete: boolean;
}
export const routeTotals = (r: Pick<PassRoute, 'price_thb' | 'kind'>, stops: PassStop[]): RouteTotals => {
  const budget = stops.reduce((s, x) => s + (Number(x.merchant_budget_thb) || 0), 0);
  const storeValue = stops.reduce((s, x) => s + (Number(x.store_value_thb) || 0), 0);
  const expectedStops = r.kind === 'half' ? 3 : 4;
  const cap = budgetCap(r.price_thb);
  return {
    stops: stops.length, expectedStops, storeValue, budget, cap,
    margin: r.price_thb - budget, overBudget: budget > cap,
    complete: stops.length === expectedStops && stops.every((s) => !!s.poi_id),
  };
};

export const refUrl = (slug: string, ref: string) =>
  `https://routte.to/pass/${slug}?ref=${encodeURIComponent(ref)}`;

// ---------------------------------------------------------------- mock store
const uid = () => Math.random().toString(36).slice(2, 10);
const mk = (n: number, d = 0) => new Date(Date.now() - (n * 86400000) - d).toISOString();
const MOCK_POIS: PoiLite[] = [
  { id: 'poi-1', name: 'Sino House Café', city: 'Phuket' },
  { id: 'poi-2', name: 'Thalang Road Noodles', city: 'Phuket' },
  { id: 'poi-3', name: 'Soi Romanee Gallery', city: 'Phuket' },
  { id: 'poi-4', name: 'Old Town Zero-Proof Bar', city: 'Phuket' },
  { id: 'poi-5', name: 'Baba Sweets', city: 'Phuket' },
];
const mockStop = (i: number, poi: PoiLite, slot: string, sv: number, mb: number): PassStop => ({
  route_id: 'r1', position: i, poi_id: poi.id, poi_name: poi.name, time_slot: slot,
  title_th: `จุดที่ ${i}`, title_en: `Stop ${i}`, menu_th: 'เซ็ตเมนู', menu_en: 'Set menu',
  store_value_thb: sv, merchant_budget_thb: mb, story_th: '', story_en: 'A short local story.', audio_url: null,
});
const db = {
  routes: [{
    id: 'r1', slug: 'phuket-old-town-heritage', city: 'Phuket', area: 'Old Town', vibe: 'heritage_local' as Vibe,
    title_th: 'เมืองเก่าภูเก็ต', title_en: 'Phuket Old Town — Heritage & local',
    blurb_th: '', blurb_en: 'Four stops through shophouse streets.', price_thb: 1290, store_value_thb: 1550,
    kind: 'full' as RouteKind, status: 'live' as RouteStatus, curator_partner_id: null,
  }] as PassRoute[],
  stops: [
    mockStop(1, MOCK_POIS[0], '09:00', 400, 180), mockStop(2, MOCK_POIS[1], '11:30', 350, 180),
    mockStop(3, MOCK_POIS[2], '14:00', 400, 180), mockStop(4, MOCK_POIS[3], '16:30', 400, 180),
  ] as PassStop[],
  partners: [
    { id: 'p1', kind: 'hotel', name: 'Sino Boutique Hotel', ref_code: 'SINO', commission_pct: 15, contact_email: 'desk@example.com', payout_details: {}, active: true },
    { id: 'p2', kind: 'creator', name: 'Mali Eats', ref_code: 'MALI', commission_pct: 5, contact_email: null, payout_details: {}, active: true },
    { id: 'p3', kind: 'ota', name: 'Klook', ref_code: 'KLOOK', commission_pct: 20, contact_email: null, payout_details: {}, active: true },
  ] as Partner[],
  orders: [
    { id: 'o1', route_id: 'r1', buyer_email: 'anna@example.com', buyer_name: 'Anna', locale: 'en', amount_thb: 1290, partner_id: 'p1', ref_code: 'SINO', status: 'paid', stripe_session_id: 'cs_1', valid_from: null, expires_at: null, created_at: mk(3) },
    { id: 'o2', route_id: 'r1', buyer_email: 'tom@example.com', buyer_name: 'Tom', locale: 'en', amount_thb: 1290, partner_id: 'p3', ref_code: 'KLOOK', status: 'paid', stripe_session_id: 'cs_2', valid_from: null, expires_at: null, created_at: mk(2) },
    { id: 'o3', route_id: 'r1', buyer_email: 'som@example.com', buyer_name: null, locale: 'th', amount_thb: 1290, partner_id: null, ref_code: null, status: 'pending', stripe_session_id: 'cs_3', valid_from: null, expires_at: null, created_at: mk(0) },
  ] as PassOrder[],
  redemptions: [
    { order_id: 'o1', stop_id: '1', poi_id: 'poi-1', redeemed_at: mk(2) },
    { order_id: 'o1', stop_id: '2', poi_id: 'poi-2', redeemed_at: mk(2) },
    { order_id: 'o2', stop_id: '1', poi_id: 'poi-1', redeemed_at: mk(1) },
  ] as Redemption[],
  payouts: [] as PayoutLine[],
};
const delay = <T,>(v: T): Promise<T> => new Promise((r) => setTimeout(() => r(structuredClone(v)), 120));
const fail = (m: string) => Promise.reject(new Error(m));
// Contract: route_id + position identifies a stop. Redemptions reference stop_id; mock uses the position as the id.
export const stopKey = (s: Pick<PassStop, 'position'>) => String(s.position);

const sbErr = (e: { message: string } | null) => { if (e) throw new Error(e.message); };
// The generated types don't know these tables yet.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any;

// ---------------------------------------------------------------- public API
export const passApi = {
  async listRoutes(): Promise<PassRoute[]> {
    if (isMockMode()) return delay(db.routes);
    const { data, error } = await sb.from('pass_routes').select('*').order('city').order('area').order('vibe');
    sbErr(error); return data || [];
  },
  async listStops(routeId: string): Promise<PassStop[]> {
    if (isMockMode()) return delay(db.stops.filter((s) => s.route_id === routeId).sort((a, b) => a.position - b.position));
    const { data, error } = await sb.from('pass_route_stops').select('*').eq('route_id', routeId).order('position');
    sbErr(error);
    const stops = (data || []) as PassStop[];
    const ids = stops.map((s) => s.poi_id).filter(Boolean) as string[];
    if (ids.length) {
      const { data: pois } = await sb.from('pois').select('id,name').in('id', ids);
      const m = new Map((pois || []).map((p: { id: string; name: string }) => [p.id, p.name]));
      stops.forEach((s) => { s.poi_name = (m.get(s.poi_id || '') as string) || undefined; });
    }
    return stops;
  },
  async saveRoute(route: PassRoute, stops: PassStop[]): Promise<PassRoute> {
    if (!/^[a-z0-9-]+$/.test(route.slug)) throw new Error('Slug: lowercase letters, numbers and dashes only');
    const t = routeTotals(route, stops);
    if (route.status === 'live' && !t.complete) throw new Error(`Live needs all ${t.expectedStops} stops with a venue`);
    if (route.status === 'live' && t.overBudget) throw new Error(`Merchant budget ฿${t.budget} is over the ฿${t.cap} cap for this price`);
    if (isMockMode()) {
      const id = route.id || `r-${uid()}`;
      if (db.routes.some((r) => r.slug === route.slug && r.id !== id)) return fail('Slug already used');
      const saved = { ...route, id };
      db.routes = [...db.routes.filter((r) => r.id !== id), saved];
      db.stops = [...db.stops.filter((s) => s.route_id !== id), ...stops.map((s, i) => ({ ...s, route_id: id, position: i + 1 }))];
      return delay(saved);
    }
    const { id: _id, ...fields } = route;
    const q = route.id ? sb.from('pass_routes').update(fields).eq('id', route.id) : sb.from('pass_routes').insert(fields);
    const { data, error } = await q.select().single();
    sbErr(error);
    const saved = data as PassRoute;
    // Replace the stop set; a failed re-insert after the delete would leave a route with no stops,
    // so the route stays draft/paused in that case rather than live.
    const del = await sb.from('pass_route_stops').delete().eq('route_id', saved.id);
    sbErr(del.error);
    const rows = stops.map((s, i) => {
      const { poi_name, ...rest } = s;
      return { ...rest, route_id: saved.id, position: i + 1 };
    });
    if (rows.length) { const ins = await sb.from('pass_route_stops').insert(rows); sbErr(ins.error); }
    return saved;
  },
  async setRouteStatus(r: PassRoute, status: RouteStatus): Promise<void> {
    if (status === 'live') await passApi.saveRoute({ ...r, status }, await passApi.listStops(r.id));
    else if (isMockMode()) { db.routes = db.routes.map((x) => (x.id === r.id ? { ...x, status } : x)); await delay(0); }
    else { const { error } = await sb.from('pass_routes').update({ status }).eq('id', r.id); sbErr(error); }
  },
  async searchPois(q: string, city?: string): Promise<PoiLite[]> {
    if (isMockMode()) return delay(MOCK_POIS.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()) && (!city || p.city === city)));
    let query = sb.from('pois').select('id,name,city').eq('is_active', true).order('name').limit(20);
    if (q.trim()) query = query.ilike('name', `%${q.trim().replace(/[%,]/g, '')}%`);
    if (city) query = query.ilike('city', `%${city}%`);
    const { data, error } = await query; sbErr(error); return data || [];
  },

  async listPartners(): Promise<Partner[]> {
    if (isMockMode()) return delay(db.partners);
    const { data, error } = await sb.from('partners').select('*').order('kind').order('name');
    sbErr(error); return data || [];
  },
  async savePartner(p: Partner): Promise<void> {
    const code = p.ref_code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,24}$/.test(code)) throw new Error('Ref code: 2–24 letters, numbers, - or _');
    if (!(p.commission_pct >= 0 && p.commission_pct <= 100)) throw new Error('Commission must be 0–100%');
    const row = { ...p, ref_code: code };
    if (isMockMode()) {
      const id = row.id || `p-${uid()}`;
      if (db.partners.some((x) => x.ref_code === code && x.id !== id)) return fail('Ref code already used');
      db.partners = [...db.partners.filter((x) => x.id !== id), { ...row, id }]; return delay(undefined);
    }
    const { id, ...fields } = row;
    const { error } = id ? await sb.from('partners').update(fields).eq('id', id) : await sb.from('partners').insert(fields);
    sbErr(error);
  },

  async listOrders(q: string, status: OrderStatus | 'all'): Promise<PassOrder[]> {
    if (isMockMode()) {
      const s = q.trim().toLowerCase();
      return delay(db.orders.filter((o) => (status === 'all' || o.status === status)
        && (!s || o.buyer_email.toLowerCase().includes(s) || (o.buyer_name || '').toLowerCase().includes(s) || o.id.includes(s) || (o.ref_code || '').toLowerCase().includes(s)))
        .sort((a, b) => b.created_at.localeCompare(a.created_at)));
    }
    const { data, error } = await sb.rpc('admin_pass_orders', { p_q: q.trim() || null, p_status: status === 'all' ? null : status, p_limit: 200 });
    sbErr(error); return data || [];
  },
  async listRedemptions(orderIds: string[]): Promise<Redemption[]> {
    if (!orderIds.length) return [];
    if (isMockMode()) return delay(db.redemptions.filter((r) => orderIds.includes(r.order_id)));
    const { data, error } = await sb.from('pass_redemptions').select('*').in('order_id', orderIds);
    sbErr(error); return data || [];
  },
  async refundOrder(orderId: string): Promise<void> {
    if (isMockMode()) {
      db.orders = db.orders.map((o) => (o.id === orderId ? { ...o, status: 'refunded' as OrderStatus } : o)); await delay(0); return;
    }
    const { error } = await sb.rpc('admin_pass_refund', { p_order_id: orderId }); sbErr(error);
  },

  async listPayoutLines(period: string): Promise<PayoutLine[]> {
    if (isMockMode()) return delay(db.payouts.filter((l) => l.period === period));
    const { data, error } = await sb.from('payout_lines').select('*').eq('period', period).order('payee_kind').order('payee_id');
    sbErr(error); return data || [];
  },
  async runPayout(period: string): Promise<void> {
    if (isMockMode()) {
      // Merchants: budget of each redeemed stop. Partners: commission on paid orders (WHT 3%).
      const lines: PayoutLine[] = [];
      for (const r of db.redemptions) {
        const o = db.orders.find((x) => x.id === r.order_id);
        const st = db.stops.find((s) => stopKey(s) === r.stop_id && s.route_id === o?.route_id);
        if (o && st && o.status === 'paid') lines.push({ payee_kind: 'merchant', payee_id: r.poi_id, order_id: o.id, stop_id: r.stop_id, amount_thb: st.merchant_budget_thb, wht_thb: 0, period, paid_at: null });
      }
      for (const o of db.orders) {
        const p = db.partners.find((x) => x.id === o.partner_id);
        if (o.status === 'paid' && p) {
          const amt = Math.round(o.amount_thb * p.commission_pct) / 100;
          lines.push({ payee_kind: 'partner', payee_id: p.id, order_id: o.id, stop_id: null, amount_thb: amt, wht_thb: Math.round(amt * 3) / 100, period, paid_at: null });
        }
      }
      db.payouts = [...db.payouts.filter((l) => l.period !== period), ...lines]; await delay(0); return;
    }
    const { error } = await sb.rpc('admin_payout_run', { p_period: period }); sbErr(error);
  },
};

export const baht = (n: number) => `฿${(Math.round(n * 100) / 100).toLocaleString('en-US')}`;
