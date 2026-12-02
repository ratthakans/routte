// Route Pass — the web product (docs/direction-v9.md, "Data contract (P1)").
// Every call to the pass backend lives in this one module. The migration and
// edge functions are written by the PM and may not exist yet, so:
//
//   • `?mock=1` (remembered for the tab) serves a sample Phuket Old Town pass
//     and keeps the whole buy → wallet → redeem → recap flow working locally.
//   • The real calls assume the shapes documented on the Raw* types below.
//     If the migration lands with different names, change them here only.
import { supabase } from '@/integrations/supabase/client';
import { track, type AnalyticsEvent } from '@/lib/analytics';

/* ------------------------------------------------------------------ types */

export type Lang = 'th' | 'en';
export type Vibe = 'slow_architectural' | 'heritage_local' | 'craft_zero_proof';

export interface PassStop {
  id: string;
  position: number;
  timeSlot: string;            // '09:00'
  title: string;
  menu: string;                // what the guest gets
  storeValue: number;          // THB
  story: string;
  audioUrl: string | null;
  placeName: string;
  lat: number | null;
  lng: number | null;
  redeemedAt: string | null;   // wallet only
}

export interface PassRoute {
  id: string;
  slug: string;
  city: string;
  area: string;
  vibe: Vibe;
  title: string;
  blurb: string;
  price: number;               // 1290
  storeValue: number;          // 1550
  kind: 'full' | 'half';
  stops: PassStop[];
}

export interface GuestbookNote { stopId: string; body: string; createdAt: string }

export interface PassWallet {
  route: PassRoute;
  buyerName: string | null;
  validFrom: string | null;    // yyyy-mm-dd
  expiresAt: string | null;
  notes: GuestbookNote[];
}

export interface RedeemStart { code: string; expiresAt: number /* epoch ms */ }

export type PassResult<T> = { ok: true; data: T } | { ok: false; reason: string };

/* Assumed raw shapes (snake_case, as the contract names columns):
 *   pass_route_public(p_slug)  → { route: {id,slug,city,area,vibe,title_th,title_en,blurb_th,blurb_en,
 *                                  price_thb,store_value_thb,kind}, stops: [stop] } | null
 *   pass_wallet(p_token)       → { order: {buyer_name,valid_from,expires_at}, route, stops: [stop + redeemed_at],
 *                                  notes: [{stop_id,body,created_at}] } | null
 *   stop = {id,position,time_slot,title_th/en,menu_th/en,store_value_thb,story_th/en,audio_url,
 *           place_name,lat,lng}      ← place_name/lat/lng are joined from `pois` by the function
 *   pass_redeem_start(p_token, p_stop_id)           → { ok, code, expires_at } | { ok:false, reason }
 *   pass_redeem_confirm(p_token, p_stop_id, p_code) → { ok } | { ok:false, reason }
 *   pass_guestbook_add(p_token, p_stop_id, p_body)  → { ok } | { ok:false, reason }
 *   edge pass-checkout  body {slug, ref, locale}    → { url }
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = Record<string, any>;

/* ------------------------------------------------------------------- mock */

const MOCK_KEY = 'routte_pass_mock';
export const isMock = (): boolean => {
  try {
    if (new URLSearchParams(window.location.search).get('mock') === '1') sessionStorage.setItem(MOCK_KEY, '1');
    return sessionStorage.getItem(MOCK_KEY) === '1';
  } catch { return false; }
};
/** A link inside the pass keeps mock mode when it's on. */
export const passLink = (path: string): string => (isMock() ? `${path}${path.includes('?') ? '&' : '?'}mock=1` : path);

const MOCK_STOPS: Raw[] = [
  {
    id: 'm1', position: 1, time_slot: '09:00', place_name: 'Thalang Kopi Counter', lat: 7.8847, lng: 98.3883,
    title_en: 'Kopi and kaya toast on Thalang Road', title_th: 'กาแฟโบราณและขนมปังสังขยา ถนนถลาง',
    menu_en: 'Hand-dripped kopi + kaya toast set', menu_th: 'กาแฟโบราณ + ขนมปังสังขยา 1 เซ็ต',
    store_value_thb: 400,
    story_en: 'The shophouse has been pulling coffee since the tin-mining days. Sit at the marble counter — the owner still decides the sugar for you.',
    story_th: 'ห้องแถวนี้ชงกาแฟมาตั้งแต่ยุคเหมืองดีบุก นั่งที่เคาน์เตอร์หินอ่อน แล้วให้เจ้าของร้านเป็นคนกำหนดความหวานให้คุณ',
  },
  {
    id: 'm2', position: 2, time_slot: '10:30', place_name: 'Soi Romanee Print Studio', lat: 7.8841, lng: 98.3865,
    title_en: 'Pull your own print on Soi Romanee', title_th: 'พิมพ์ภาพของคุณเองที่ซอยรมณีย์',
    menu_en: 'Block-print a postcard + tea', menu_th: 'พิมพ์บล็อกโปสการ์ด 1 ใบ + ชา',
    store_value_thb: 350,
    story_en: 'A two-person studio in a Sino-Portuguese shophouse. The blocks are carved from old doorframes of the street itself.',
    story_th: 'สตูดิโอเล็ก ๆ สองคนในห้องแถวชิโน-โปรตุกีส บล็อกพิมพ์แกะจากวงกบประตูเก่าของย่านนี้',
  },
  {
    id: 'm3', position: 3, time_slot: '12:30', place_name: 'Dibuk Road Noodle House', lat: 7.8832, lng: 98.3871,
    title_en: 'Hokkien mee lunch on Dibuk Road', title_th: 'หมี่ฮกเกี้ยนมื้อเที่ยง ถนนดีบุก',
    menu_en: 'Hokkien noodles + herbal iced tea', menu_th: 'หมี่ฮกเกี้ยน + ชาสมุนไพรเย็น',
    store_value_thb: 450,
    story_en: 'Third generation, one wok, one recipe. Ask for the chilli that is not on the table.',
    story_th: 'รุ่นที่สามแล้ว กระทะเดียว สูตรเดียว ลองขอพริกที่ไม่ได้วางไว้บนโต๊ะดู',
  },
  {
    id: 'm4', position: 4, time_slot: '15:00', place_name: 'Krabi Road Zero-Proof Bar', lat: 7.8858, lng: 98.3894,
    title_en: 'Zero-proof tasting to close the day', title_th: 'เครื่องดื่มไร้แอลกอฮอล์ ปิดท้ายวัน',
    menu_en: 'Three-glass zero-proof flight (0.0% ABV)', menu_th: 'เซ็ตเครื่องดื่มไร้แอลกอฮอล์ 3 แก้ว (0.0%)',
    store_value_thb: 350,
    story_en: 'Local fruit, bitter bark and smoked tea, built into drinks that taste like the afternoon. No alcohol.',
    story_th: 'ผลไม้ท้องถิ่น เปลือกไม้ขม และชารมควัน ผสมเป็นเครื่องดื่มรสบ่ายแก่ ๆ ไม่มีแอลกอฮอล์',
  },
];
const MOCK_ROUTE: Raw = {
  id: 'mock-route', slug: 'phuket-old-town-slow', city: 'Phuket', area: 'Old Town', vibe: 'slow_architectural' as Vibe,
  title_en: 'Slow Old Town — shophouses, kopi and print', title_th: 'เมืองเก่าแบบช้า ๆ — ห้องแถว กาแฟ และงานพิมพ์',
  blurb_en: 'Four stops in one neighbourhood, one unhurried day: coffee, craft, lunch and a zero-proof toast. Walk it in your own time.',
  blurb_th: 'สี่จุดในย่านเดียว หนึ่งวันแบบไม่เร่งรีบ กาแฟ งานคราฟต์ มื้อเที่ยง และเครื่องดื่มไร้แอลกอฮอล์ เดินตามจังหวะของคุณเอง',
  price_thb: 1290, store_value_thb: 1550, kind: 'full',
};

const MOCK_STATE_KEY = 'routte_pass_mock_state';
interface MockState { redeemed: Record<string, string>; notes: GuestbookNote[]; code?: { stopId: string; code: string; expiresAt: number } }
const readMock = (): MockState => {
  try { return JSON.parse(sessionStorage.getItem(MOCK_STATE_KEY) || '') as MockState; } catch { return { redeemed: {}, notes: [] }; }
};
const writeMock = (s: MockState) => { try { sessionStorage.setItem(MOCK_STATE_KEY, JSON.stringify(s)); } catch { /* ignore */ } };
/** Test hook: ?mock=1&redeemed=all marks every stop redeemed (for the recap screenshot). */
const mockPreRedeem = (s: MockState): MockState => {
  try {
    const q = new URLSearchParams(window.location.search).get('redeemed');
    if (q === 'all' && !Object.keys(s.redeemed).length) {
      MOCK_STOPS.forEach((st, i) => { s.redeemed[st.id] = new Date(Date.now() - (4 - i) * 3600e3).toISOString(); });
      writeMock(s);
    }
  } catch { /* ignore */ }
  return s;
};

/* -------------------------------------------------------------- normalise */

const pick = (o: Raw, key: string, lang: Lang): string => String(o[`${key}_${lang}`] ?? o[`${key}_en`] ?? o[`${key}_th`] ?? '');

const toStop = (s: Raw, lang: Lang): PassStop => ({
  id: String(s.id ?? s.stop_id),
  position: Number(s.position),
  timeSlot: String(s.time_slot ?? ''),
  title: pick(s, 'title', lang),
  menu: pick(s, 'menu', lang),
  storeValue: Number(s.store_value_thb ?? 0),
  story: pick(s, 'story', lang),
  audioUrl: typeof s.audio_url === 'string' && s.audio_url.startsWith('https://') ? s.audio_url : null,
  placeName: String(s.place_name ?? ''),
  lat: Number.isFinite(Number(s.lat)) && s.lat != null ? Number(s.lat) : null,
  lng: Number.isFinite(Number(s.lng)) && s.lng != null ? Number(s.lng) : null,
  redeemedAt: s.redeemed_at ? String(s.redeemed_at) : null,
});

const toRoute = (r: Raw, stops: Raw[], lang: Lang): PassRoute => ({
  id: String(r.id), slug: String(r.slug), city: String(r.city ?? ''), area: String(r.area ?? ''),
  vibe: r.vibe as Vibe, title: pick(r, 'title', lang), blurb: pick(r, 'blurb', lang),
  price: Number(r.price_thb ?? 1290), storeValue: Number(r.store_value_thb ?? 0),
  kind: r.kind === 'half' ? 'half' : 'full',
  stops: [...stops].map((s) => toStop(s, lang)).sort((a, b) => a.position - b.position),
});

const reasonOf = (error: unknown, data: Raw | null): string =>
  (data && typeof data.reason === 'string' && data.reason) || (error ? 'network' : 'unknown');
const rpc = (name: string, args: Raw) => (supabase.rpc as any)(name, args) as Promise<{ data: Raw | null; error: unknown }>;

/* ------------------------------------------------------------------- API */

export async function fetchRoute(slug: string, lang: Lang): Promise<PassRoute | null> {
  if (isMock()) return toRoute(MOCK_ROUTE, MOCK_STOPS, lang);
  const { data, error } = await rpc('pass_route_public', { p_slug: slug });
  if (error || !data?.route) return null;
  return toRoute(data.route, data.stops ?? [], lang);
}

export async function fetchWallet(token: string, lang: Lang): Promise<PassWallet | null> {
  if (isMock()) {
    const st = mockPreRedeem(readMock());
    const stops = MOCK_STOPS.map((s) => ({ ...s, redeemed_at: st.redeemed[s.id] ?? null }));
    return {
      route: toRoute(MOCK_ROUTE, stops, lang), buyerName: 'Mali',
      validFrom: new Date().toISOString().slice(0, 10), expiresAt: null, notes: st.notes,
    };
  }
  const { data, error } = await rpc('pass_wallet', { p_token: token });
  if (error || !data?.route) return null;
  return {
    route: toRoute(data.route, data.stops ?? [], lang),
    buyerName: data.order?.buyer_name ?? null,
    validFrom: data.order?.valid_from ?? null,
    expiresAt: data.order?.expires_at ?? null,
    notes: (data.notes ?? []).map((n: Raw) => ({ stopId: String(n.stop_id), body: String(n.body), createdAt: String(n.created_at) })),
  };
}

export async function redeemStart(token: string, stopId: string): Promise<PassResult<RedeemStart>> {
  if (isMock()) {
    const s = readMock();
    const code = String(100000 + Math.floor(Math.random() * 900000));
    const expiresAt = Date.now() + 90_000;
    s.code = { stopId, code, expiresAt };
    writeMock(s);
    return { ok: true, data: { code, expiresAt } };
  }
  const { data, error } = await rpc('pass_redeem_start', { p_token: token, p_stop_id: stopId });
  if (error || !data?.ok) return { ok: false, reason: reasonOf(error, data) };
  const expiresAt = data.expires_at ? new Date(String(data.expires_at)).getTime() : Date.now() + 90_000;
  return { ok: true, data: { code: String(data.code), expiresAt } };
}

export async function redeemConfirm(token: string, stopId: string, code: string): Promise<PassResult<null>> {
  if (isMock()) {
    const s = readMock();
    if (!s.code || s.code.stopId !== stopId || s.code.code !== code) return { ok: false, reason: 'bad_code' };
    if (Date.now() > s.code.expiresAt) return { ok: false, reason: 'expired' };
    s.redeemed[stopId] = new Date().toISOString();
    delete s.code;
    writeMock(s);
    return { ok: true, data: null };
  }
  const { data, error } = await rpc('pass_redeem_confirm', { p_token: token, p_stop_id: stopId, p_code: code });
  return !error && data?.ok ? { ok: true, data: null } : { ok: false, reason: reasonOf(error, data) };
}

export async function addGuestbookNote(token: string, stopId: string, body: string): Promise<PassResult<null>> {
  const text = body.trim().slice(0, 280);
  if (!text) return { ok: false, reason: 'empty' };
  if (isMock()) {
    const s = readMock();
    s.notes = [...s.notes.filter((n) => n.stopId !== stopId), { stopId, body: text, createdAt: new Date().toISOString() }];
    writeMock(s);
    return { ok: true, data: null };
  }
  const { data, error } = await rpc('pass_guestbook_add', { p_token: token, p_stop_id: stopId, p_body: text });
  return !error && data?.ok ? { ok: true, data: null } : { ok: false, reason: reasonOf(error, data) };
}

/* ------------------------------------------------------------ attribution */

const REF_KEY = 'routte_pass_ref';
/** `?ref=` (hotel, creator, OTA) is remembered so it survives a language switch or a reload before checkout. */
export function passRef(): string | null {
  try {
    const q = new URLSearchParams(window.location.search).get('ref');
    const clean = q?.trim().slice(0, 64);
    if (clean && /^[A-Za-z0-9_-]+$/.test(clean)) localStorage.setItem(REF_KEY, clean);
    return localStorage.getItem(REF_KEY);
  } catch { return null; }
}

/** Starts Stripe Checkout (guest, no account). Returns the hosted URL to send the buyer to. */
export async function startCheckout(slug: string, lang: Lang): Promise<PassResult<{ url: string }>> {
  if (isMock()) return { ok: true, data: { url: passLink('/pass/w/mock-token') } };
  const { data, error } = await supabase.functions.invoke('pass-checkout', { body: { slug, ref: passRef(), locale: lang } });
  const url = (data as Raw | null)?.url;
  if (error || typeof url !== 'string') return { ok: false, reason: reasonOf(error, data as Raw | null) };
  return { ok: true, data: { url } };
}

/* ------------------------------------------------------------------ utils */

/** Google Maps walking directions to one stop. Coordinates first, place name as the fallback. */
export function mapsUrl(stop: Pick<PassStop, 'lat' | 'lng' | 'placeName'>, city = ''): string {
  const dest = stop.lat != null && stop.lng != null ? `${stop.lat},${stop.lng}` : `${stop.placeName} ${city}`.trim();
  return `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${encodeURIComponent(dest)}`;
}

export const thb = (n: number): string => `฿${n.toLocaleString('en-US')}`;

export const VIBE_KEYS: Vibe[] = ['slow_architectural', 'heritage_local', 'craft_zero_proof'];

/** Pass funnel events. Not in the shared AnalyticsEvent union yet (PM owns src/lib), so cast here. */
export const trackPass = (event: `pass_${string}`, props?: Record<string, string | number | boolean | undefined>) =>
  track(event as AnalyticsEvent, props as never);
