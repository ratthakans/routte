// Route Pass — merchant data layer, built on contract v2
// (supabase/migrations/20261204090000_route_pass_v2.sql). One module so the
// backend and a later payments swap touch one file. Money is integer satang;
// format it once with ./money.
//
// Mock mode: VITE_PASS_MOCK=1, localStorage `routte_pass_mock`="1", or
// automatically when the server says the function/table is missing (the
// migration is not applied yet).
/* eslint-disable @typescript-eslint/no-explicit-any -- contract tables/RPCs are not in the generated types yet */
import { supabase } from '@/integrations/supabase/client';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
const sb = supabase as any;

/** A stop of a live route that is at this venue: what to serve and what it pays. */
export interface PassStop {
  stop_id: string;
  route_slug: string;
  route_title_th: string;
  route_title_en: string;
  time_slot: string | null; // 'HH:MM'
  menu_th: string;
  menu_en: string;
  merchant_budget_satang: number;
}

export interface PassRedemption {
  id: string;
  stop_id: string;
  redeemed_at: string;
  merchant_budget_satang: number;
  status?: 'confirmed' | 'voided'; // history only
}

export interface PassToday {
  stops: PassStop[];
  /** Paid, unexpired passes that have this venue as a stop and have not redeemed it yet. */
  active_passes: number;
  redeemed_today: PassRedemption[];
}

export interface PayoutLine {
  order_id: string;
  stop_id: string | null;
  amount_satang: number;
  wht_satang: number;
  vat_satang: number;
}

export interface PayoutPeriod {
  runId: string;
  periodStart: string | null; // null when the run row is not readable by the venue
  periodEnd: string | null;
  status: 'draft' | 'locked' | 'paid' | null;
  paidAt: string | null;
  lines: PayoutLine[];
  grossSatang: number;
  whtSatang: number;
  vatSatang: number;
  netSatang: number;
}

// ---- mock mode -----------------------------------------------------------
const MOCK_KEY = 'routte_pass_mock';
let autoMock = false;

// Mock data must never reach a real venue: outside dev builds only an explicit
// build-time VITE_PASS_MOCK=1 turns it on (preview deploys), never a stored
// flag and never a fallback after a server error.
const MOCK_ALLOWED = import.meta.env.DEV || import.meta.env.VITE_PASS_MOCK === '1';

export function isPassMock(): boolean {
  if (!MOCK_ALLOWED) return false;
  if (autoMock) return true;
  if (import.meta.env.VITE_PASS_MOCK === '1') return true;
  try { return localStorage.getItem(MOCK_KEY) === '1'; } catch { return false; }
}

/** The migration isn't applied: in dev fall back to mock data, in production
 *  surface the error (a venue must never be shown made-up passes). */
function fallBackToMock(error: any): void {
  if (!MOCK_ALLOWED) throw new Error(error?.message || 'route pass unavailable');
  autoMock = true;
}

const missing = (e: any) =>
  ['PGRST202', 'PGRST205', '42883', '42P01'].includes(e?.code) || /could not find|does not exist/i.test(e?.message || '');

const iso = (d: Date) => d.toISOString();
const ago = (days: number, h: number, m = 0) => {
  const d = new Date(); d.setDate(d.getDate() - days); d.setHours(h, m, 0, 0); return iso(d);
};
const day = (daysAgo: number) => ago(daysAgo, 12).slice(0, 10);

const MOCK_STOPS: PassStop[] = [
  { stop_id: 's-a', route_slug: 'old-town-slow', route_title_th: 'เมืองเก่าภูเก็ต · ช้าๆ แบบสถาปัตย์', route_title_en: 'Phuket Old Town · Slow architectural', time_slot: '09:00', menu_th: 'กาแฟดริปหนึ่งแก้ว + ขนมปังไส้หมูหยองฮกเกี้ยน', menu_en: 'One pour-over coffee + Hokkien-style pork floss toast', merchant_budget_satang: 18000 },
  { stop_id: 's-b', route_slug: 'old-town-heritage', route_title_th: 'เมืองเก่าภูเก็ต · มรดกท้องถิ่น', route_title_en: 'Phuket Old Town · Local heritage', time_slot: '10:30', menu_th: 'ชาชักเย็น + ขนมโอ้เอ๋ว', menu_en: 'Iced pulled tea + o-aew jelly dessert', merchant_budget_satang: 18000 },
];
let mockToday: PassToday = {
  stops: MOCK_STOPS,
  active_passes: 4,
  redeemed_today: [{ id: 'r-1', stop_id: 's-a', redeemed_at: ago(0, 9, 12), merchant_budget_satang: 18000 }],
};
const mockHistory: PassRedemption[] = Array.from({ length: 9 }, (_, i) => ({
  id: `h-${i}`, stop_id: i % 3 === 2 ? 's-b' : 's-a', status: i === 4 ? 'voided' : 'confirmed',
  redeemed_at: ago(1 + i, 9 + (i % 3), 5 * i), merchant_budget_satang: 18000,
}));
const mockLines = (n: number): PayoutLine[] => Array.from({ length: n }, (_, i) => ({ order_id: `o-${i}`, stop_id: 's-a', amount_satang: 18000, wht_satang: 540, vat_satang: 0 }));
const mockRuns = [
  { id: 'run-2', start: day(13), end: day(0), status: 'draft' as const, paid: null as string | null, lines: mockLines(5) },
  { id: 'run-1', start: day(27), end: day(14), status: 'paid' as const, paid: ago(10, 12), lines: mockLines(7) },
];

// ---- calls ---------------------------------------------------------------
export async function getPassToday(poiId: string): Promise<PassToday> {
  if (!isPassMock()) {
    const { data, error } = await rpc('merchant_pass_today', { p_poi_id: poiId });
    if (!error) {
      const d = (data || {}) as Partial<PassToday>;
      return { stops: d.stops ?? [], active_passes: Number(d.active_passes ?? 0), redeemed_today: d.redeemed_today ?? [] };
    }
    if (!missing(error)) throw new Error(error.message);
    fallBackToMock(error);
  }
  return mockToday;
}

export async function getPassHistory(poiId: string, from: string, to: string): Promise<PassRedemption[]> {
  if (!isPassMock()) {
    const { data, error } = await rpc('merchant_pass_history', { p_poi_id: poiId, p_from: from, p_to: to });
    if (!error) return (data || []) as PassRedemption[];
    if (!missing(error)) throw new Error(error.message);
    fallBackToMock(error);
  }
  return mockHistory.filter((r) => { const d = r.redeemed_at.slice(0, 10); return d >= from && d <= to; });
}

/** Stops at this venue (owner can read them), to label history rows by menu. */
export async function getVenueStops(poiId: string): Promise<Record<string, Pick<PassStop, 'menu_th' | 'menu_en' | 'route_title_th' | 'route_title_en'>>> {
  if (isPassMock()) return Object.fromEntries(MOCK_STOPS.map((s) => [s.stop_id, s]));
  const { data, error } = await sb.from('pass_route_stops')
    .select('id,menu_th,menu_en,pass_routes(title_th,title_en)').eq('poi_id', poiId);
  if (error) return {}; // labels are a nicety; the rows still render
  const out: Record<string, any> = {};
  for (const s of (data || []) as any[]) {
    out[s.id] = { menu_th: s.menu_th, menu_en: s.menu_en, route_title_th: s.pass_routes?.title_th ?? '', route_title_en: s.pass_routes?.title_en ?? '' };
  }
  return out;
}

/** Merchant payout lines grouped by payout run, newest first. */
export async function getPassPayouts(poiId: string): Promise<PayoutPeriod[]> {
  type Row = PayoutLine & { payout_run_id: string; payout_runs?: { period_start: string; period_end: string; status: 'draft' | 'locked' | 'paid'; paid_at: string | null } | null };
  let rows: Row[];
  if (!isPassMock()) {
    const { data, error } = await sb.from('payout_lines')
      .select('payout_run_id,order_id,stop_id,amount_satang,wht_satang,vat_satang,payout_runs(period_start,period_end,status,paid_at)')
      .eq('payee_kind', 'merchant').eq('payee_id', poiId);
    if (error && !missing(error)) throw new Error(error.message);
    if (error) { fallBackToMock(error); rows = []; } else rows = (data || []) as Row[];
  } else {
    rows = [];
  }
  if (autoMock || isPassMock()) {
    rows = mockRuns.flatMap((r) => r.lines.map((l) => ({ ...l, payout_run_id: r.id, payout_runs: { period_start: r.start, period_end: r.end, status: r.status, paid_at: r.paid } })));
  }
  const by = new Map<string, Row[]>();
  for (const r of rows) by.set(r.payout_run_id, [...(by.get(r.payout_run_id) || []), r]);
  return [...by.entries()].map(([runId, ls]) => {
    const run = ls[0].payout_runs ?? null;
    const grossSatang = ls.reduce((s, l) => s + Number(l.amount_satang), 0);
    const whtSatang = ls.reduce((s, l) => s + Number(l.wht_satang), 0);
    const vatSatang = ls.reduce((s, l) => s + Number(l.vat_satang), 0);
    return {
      runId, periodStart: run?.period_start ?? null, periodEnd: run?.period_end ?? null, status: run?.status ?? null,
      paidAt: run?.paid_at ?? null, lines: ls, grossSatang, whtSatang, vatSatang, netSatang: grossSatang - whtSatang,
    };
  }).sort((a, b) => (b.periodEnd ?? '').localeCompare(a.periodEnd ?? ''));
}

/** Calls `onChange` when a redemption lands for this venue and `onStatus(live)` as the channel connects/drops. */
export function subscribePassRedemptions(poiId: string, onChange: () => void, onStatus?: (live: boolean) => void): () => void {
  if (isPassMock()) {
    mockListeners.add(onChange); onStatus?.(true);
    return () => { mockListeners.delete(onChange); };
  }
  const ch = supabase
    .channel(`pass-redemptions:${poiId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pass_redemptions', filter: `poi_id=eq.${poiId}` }, () => onChange())
    // A void (refund after redemption) changes today's list too.
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'pass_redemptions', filter: `poi_id=eq.${poiId}` }, () => onChange())
    .subscribe((status: string) => onStatus?.(status === 'SUBSCRIBED'));
  return () => { void supabase.removeChannel(ch); };
}

const mockListeners = new Set<() => void>();

/** Mock mode only: the next pass "redeems", as the realtime event would. */
export function simulatePassArrival(): void {
  if (mockToday.active_passes <= 0) return;
  const stop = MOCK_STOPS[mockToday.redeemed_today.length % MOCK_STOPS.length];
  mockToday = {
    ...mockToday,
    active_passes: mockToday.active_passes - 1,
    redeemed_today: [{ id: `r-${Date.now()}`, stop_id: stop.stop_id, redeemed_at: iso(new Date()), merchant_budget_satang: stop.merchant_budget_satang }, ...mockToday.redeemed_today],
  };
  mockListeners.forEach((cb) => cb());
}
