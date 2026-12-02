// Route Pass — merchant data layer (direction v9, "Data contract (P1)").
// One module so the backend swap (and a later Omise change) touches one file.
//
// The migration is owned by the PM and does not exist yet, so every call has
// a mock mode: on when VITE_PASS_MOCK=1, when localStorage `routte_pass_mock`
// is "1", or automatically when the server says the function/table is missing.
// Return shapes below are what this app ASSUMES from the contract; adjust the
// mapping here if the migration differs.
/* eslint-disable @typescript-eslint/no-explicit-any -- contract tables/RPCs are not in the generated types yet */
import { supabase } from '@/integrations/supabase/client';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
const sb = supabase as any;

/** One stop of a pass at this venue: expected today, or already redeemed. */
export interface PassStopRow {
  order_id: string;
  stop_id: string;
  guest_name: string | null;
  route_title_th: string;
  route_title_en: string;
  time_slot: string | null; // '09:00'
  menu_th: string;          // what the guest gets — shown big to staff
  menu_en: string;
  merchant_budget_thb: number;
  redeemed_at: string | null; // null = expected, not yet arrived
}

export interface PayoutLine {
  order_id: string;
  stop_id: string | null;
  amount_thb: number;
  wht_thb: number;
  period: string; // date
  paid_at: string | null;
}

export interface PayoutPeriod {
  period: string;
  lines: PayoutLine[];
  gross: number;
  wht: number;
  net: number;
  paid: boolean;
}

// ---- mock mode -----------------------------------------------------------
const MOCK_KEY = 'routte_pass_mock';
let autoMock = false; // flipped when the backend reports the contract is missing

export function isPassMock(): boolean {
  if (autoMock) return true;
  if (import.meta.env.VITE_PASS_MOCK === '1') return true;
  try { return localStorage.getItem(MOCK_KEY) === '1'; } catch { return false; }
}

const missing = (e: any) =>
  ['PGRST202', 'PGRST205', '42883', '42P01'].includes(e?.code) || /could not find|does not exist/i.test(e?.message || '');

const iso = (d: Date) => d.toISOString();
const todayStr = () => new Date().toISOString().slice(0, 10);
const at = (daysAgo: number, h: number, m = 0) => {
  const d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(h, m, 0, 0); return iso(d);
};

let mockToday: PassStopRow[] = [
  { order_id: 'o-1001', stop_id: 's-2', guest_name: 'Anna K.', route_title_th: 'เมืองเก่าภูเก็ต · ช้าๆ แบบสถาปัตย์', route_title_en: 'Phuket Old Town · Slow architectural', time_slot: '09:00', menu_th: 'กาแฟดริปหนึ่งแก้ว + ขนมปังไส้หมูหยองฮกเกี้ยน', menu_en: 'One pour-over coffee + Hokkien-style pork floss toast', merchant_budget_thb: 180, redeemed_at: at(0, 9, 12) },
  { order_id: 'o-1002', stop_id: 's-2', guest_name: 'Tom & Lek', route_title_th: 'เมืองเก่าภูเก็ต · ช้าๆ แบบสถาปัตย์', route_title_en: 'Phuket Old Town · Slow architectural', time_slot: '09:00', menu_th: 'กาแฟดริปหนึ่งแก้ว + ขนมปังไส้หมูหยองฮกเกี้ยน', menu_en: 'One pour-over coffee + Hokkien-style pork floss toast', merchant_budget_thb: 180, redeemed_at: null },
  { order_id: 'o-1003', stop_id: 's-2', guest_name: null, route_title_th: 'เมืองเก่าภูเก็ต · มรดกท้องถิ่น', route_title_en: 'Phuket Old Town · Local heritage', time_slot: '10:30', menu_th: 'ชาชักเย็น + ขนมโอ้เอ๋ว', menu_en: 'Iced pulled tea + o-aew jelly dessert', merchant_budget_thb: 180, redeemed_at: null },
];

const mockHistory: PassStopRow[] = Array.from({ length: 9 }, (_, i) => ({
  order_id: `o-${900 + i}`, stop_id: 's-2', guest_name: i % 3 ? null : 'Guest',
  route_title_th: 'เมืองเก่าภูเก็ต · ช้าๆ แบบสถาปัตย์', route_title_en: 'Phuket Old Town · Slow architectural',
  time_slot: '09:00', menu_th: 'กาแฟดริปหนึ่งแก้ว + ขนมปังไส้หมูหยองฮกเกี้ยน', menu_en: 'One pour-over coffee + Hokkien-style pork floss toast',
  merchant_budget_thb: 180, redeemed_at: at(1 + i, 9 + (i % 3), 5 * i),
}));

const mockPayouts: PayoutLine[] = [
  ...Array.from({ length: 5 }, (_, i) => ({ order_id: `o-${900 + i}`, stop_id: 's-2', amount_thb: 180, wht_thb: 5.4, period: at(0, 0).slice(0, 10), paid_at: null })),
  ...Array.from({ length: 7 }, (_, i) => ({ order_id: `o-${800 + i}`, stop_id: 's-2', amount_thb: 180, wht_thb: 5.4, period: at(14, 0).slice(0, 10), paid_at: at(10, 12) })),
];

// ---- calls ---------------------------------------------------------------
export async function getPassToday(poiId: string): Promise<PassStopRow[]> {
  if (!isPassMock()) {
    const { data, error } = await rpc('merchant_pass_today', { poi_id: poiId });
    if (!error) return (data || []) as PassStopRow[];
    if (!missing(error)) throw new Error(error.message);
    autoMock = true;
  }
  return mockToday;
}

export async function getPassHistory(poiId: string, from: string, to: string): Promise<PassStopRow[]> {
  if (!isPassMock()) {
    const { data, error } = await rpc('merchant_pass_history', { poi_id: poiId, from, to });
    if (!error) return (data || []) as PassStopRow[];
    if (!missing(error)) throw new Error(error.message);
    autoMock = true;
  }
  // `to` is an inclusive date; compare on the date part.
  return mockHistory.filter((r) => {
    const d = (r.redeemed_at || '').slice(0, 10);
    return d >= from && d <= to;
  });
}

/** Merchant payout lines for this venue, grouped by bi-weekly period (newest first). */
export async function getPassPayouts(poiId: string): Promise<PayoutPeriod[]> {
  let lines: PayoutLine[];
  if (!isPassMock()) {
    const { data, error } = await sb.from('payout_lines')
      .select('order_id,stop_id,amount_thb,wht_thb,period,paid_at')
      .eq('payee_kind', 'merchant').eq('payee_id', poiId).order('period', { ascending: false });
    if (error && !missing(error)) throw new Error(error.message);
    if (error) { autoMock = true; lines = mockPayouts; } else lines = (data || []) as PayoutLine[];
  } else {
    lines = mockPayouts;
  }
  const by = new Map<string, PayoutLine[]>();
  for (const l of lines) by.set(l.period, [...(by.get(l.period) || []), l]);
  return [...by.entries()]
    .map(([period, ls]) => {
      const gross = ls.reduce((s, l) => s + Number(l.amount_thb), 0);
      const wht = ls.reduce((s, l) => s + Number(l.wht_thb), 0);
      return { period, lines: ls, gross, wht, net: gross - wht, paid: ls.every((l) => !!l.paid_at) };
    })
    .sort((a, b) => b.period.localeCompare(a.period));
}

/** Calls `onRedeemed` whenever a redemption lands for this venue. Returns unsubscribe. */
export function subscribePassRedemptions(poiId: string, onRedeemed: () => void): () => void {
  if (isPassMock()) { mockListeners.add(onRedeemed); return () => { mockListeners.delete(onRedeemed); }; }
  const ch = supabase
    .channel(`pass-redemptions:${poiId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'pass_redemptions', filter: `poi_id=eq.${poiId}` }, () => onRedeemed())
    .subscribe();
  return () => { supabase.removeChannel(ch); };
}

const mockListeners = new Set<() => void>();

/** Mock mode only: the next expected guest "redeems", as the realtime event would. */
export function simulatePassArrival(): void {
  const next = mockToday.find((r) => !r.redeemed_at);
  if (!next) return;
  mockToday = mockToday.map((r) => (r === next ? { ...r, redeemed_at: iso(new Date()) } : r));
  mockListeners.forEach((cb) => cb());
}

export { todayStr };
