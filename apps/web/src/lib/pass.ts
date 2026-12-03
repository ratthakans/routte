// Route Pass — the web product (docs/direction-v9.md, contract v2 in
// supabase/migrations/20261204090000_route_pass_v2.sql and functions/pass-checkout).
// Every call to the pass backend lives in this one module.
//
//   • `?mock=1` (remembered for the tab) serves the sample pass in src/lib/passSample.ts, which is
//     written in the backend's exact JSON shape, so the mock runs through the same normalisers.
//   • Supabase and analytics are imported on demand: the public sales page must not ship them
//     on first paint.
import { SAMPLE_ROUTE } from '@/lib/passSample';

/* ------------------------------------------------------------------ types */

export type Lang = 'th' | 'en' | 'zh'; // route data has th/en only: zh falls back to English
export type Vibe = 'slow_architectural' | 'heritage_local' | 'craft_zero_proof';

export interface PassStop {
  id: string;
  position: number;
  timeSlot: string;            // '09:00'
  title: string;
  menu: string;                // what the guest is served
  why: string;                 // "why Routte picked this"
  venue: string;
  lat: number | null;
  lng: number | null;
  photoUrl: string | null;
  storeValueSatang: number;
  redeemedAt: string | null;   // wallet only
}

export interface PassRoute {
  id: string;
  slug: string;
  city: string;
  area: string;
  vibe: Vibe;
  kind: 'full' | 'half';
  title: string;
  blurb: string;
  heroUrl: string | null;
  priceSatang: number;         // 129000 = ฿1,290
  storeValueSatang: number;
  validDays: number;
  stops: PassStop[];
}

export type OrderStatus = 'pending' | 'paid' | 'expired' | 'refunded' | 'cancelled';
export interface PassOrder {
  id: string;
  ref: string | null;          // 8-character pass ref staff can type if the code fails (merchant_pass_redeem)
  status: OrderStatus;
  buyerName: string | null;
  locale: Lang;
  validFrom: string | null;    // yyyy-mm-dd (Asia/Bangkok)
  expiresAt: string | null;
  amountSatang: number;
}

export interface GuestbookNote { stopId: string; body: string }
export interface PassWallet { order: PassOrder; route: PassRoute; notes: GuestbookNote[] }
export interface RedeemStart { code: string; expiresAt: number /* epoch ms */ }

/** Error codes the backend returns (`{error}` from the RPCs, `{error, code}` from pass-checkout) plus client-side ones. */
export type PassErrorCode =
  | 'not_found' | 'not_paid' | 'expired' | 'wrong_stop' | 'already_redeemed' | 'too_many' | 'code_invalid_or_expired'
  | 'not_redeemed' | 'bad_email' | 'missing_slug' | 'route_not_available' | 'payments_not_configured' | 'server_error'
  | 'network' | 'unknown';
const KNOWN: PassErrorCode[] = ['not_found', 'not_paid', 'expired', 'wrong_stop', 'already_redeemed', 'too_many', 'code_invalid_or_expired',
  'not_redeemed', 'bad_email', 'missing_slug', 'route_not_available', 'payments_not_configured', 'server_error'];

// (tsconfig is not strict, so a discriminated union doesn't narrow: both arms declare both fields.)
export type PassResult<T> = { ok: true; data: T; code?: undefined } | { ok: false; code: PassErrorCode; data?: undefined };
const fail = (code: PassErrorCode): { ok: false; code: PassErrorCode } => ({ ok: false, code });
const asCode = (v: unknown): PassErrorCode => (KNOWN.includes(v as PassErrorCode) ? (v as PassErrorCode) : 'unknown');

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = Record<string, any>;

/* ---------------------------------------------------------------- backend */

const client = async () => (await import('@/integrations/supabase/client')).supabase as unknown as {
  rpc: (fn: string, args: object) => Promise<{ data: Raw | null; error: unknown }>;
  functions: { invoke: (fn: string, o: { body: object }) => Promise<{ data: Raw | null; error: ({ context?: Response } & Error) | null }> };
};
const rpc = async (fn: string, args: object) => (await client()).rpc(fn, args);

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

const MOCK_STATE_KEY = 'routte_pass_mock_state_v2';
interface MockState { redeemed: Record<string, string>; notes: Record<string, string>; code?: { stopId: string; code: string; expiresAt: number }; pendingPolls: number }
const readMock = (): MockState => {
  try { const m = JSON.parse(sessionStorage.getItem(MOCK_STATE_KEY) || '') as MockState; return { ...m, pendingPolls: m.pendingPolls ?? 0 }; } catch { return { redeemed: {}, notes: {}, pendingPolls: 0 }; }
};
const writeMock = (s: MockState) => { try { sessionStorage.setItem(MOCK_STATE_KEY, JSON.stringify(s)); } catch { /* ignore */ } };

/** Mock of pass_wallet(token) in the backend's shape. `?paid=1` returns `pending` once, like a webhook that hasn't landed yet. */
function mockWalletRaw(): Raw {
  const s = readMock();
  const q = new URLSearchParams(window.location.search);
  if (q.get('redeemed') === 'all' && !Object.keys(s.redeemed).length) {
    SAMPLE_ROUTE.stops.forEach((st: Raw, i: number) => { s.redeemed[st.id] = new Date(Date.now() - (4 - i) * 3600e3).toISOString(); });
    writeMock(s);
  }
  let status: OrderStatus = 'paid';
  if (q.get('paid') === '1' && s.pendingPolls < 1) { status = 'pending'; s.pendingPolls += 1; writeMock(s); }
  return {
    order: { id: 'mock-order', ref: 'A1B2C3D4', status, buyer_name: 'Mali', locale: 'en', valid_from: new Date().toISOString().slice(0, 10), expires_at: new Date(Date.now() + 30 * 864e5).toISOString(), amount_satang: SAMPLE_ROUTE.price_satang },
    route: SAMPLE_ROUTE,
    redeemed: Object.entries(s.redeemed).map(([stop_id, redeemed_at]) => ({ stop_id, redeemed_at })),
    notes: Object.entries(s.notes).map(([stop_id, body]) => ({ stop_id, body })),
  };
}

/* -------------------------------------------------------------- normalise */

const pick = (o: Raw, key: string, lang: Lang): string => String(o[`${key}_${lang}`] ?? o[`${key}_en`] ?? o[`${key}_th`] ?? '');
/** Only https images (or our own /assets paths, used by the sample) are ever rendered. */
const safeUrl = (v: unknown): string | null => (typeof v === 'string' && (v.startsWith('https://') || (v.startsWith('/') && !v.startsWith('//'))) ? v : null);
const num = (v: unknown): number | null => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export const toStop = (s: Raw, lang: Lang, redeemedAt: string | null = null): PassStop => ({
  id: String(s.id), position: Number(s.position), timeSlot: String(s.time_slot ?? ''),
  title: pick(s, 'title', lang), menu: pick(s, 'menu', lang), why: pick(s, 'why', lang),
  venue: String(s.venue ?? ''), lat: num(s.lat), lng: num(s.lng),
  photoUrl: safeUrl(s.photo_url),
  storeValueSatang: Number(s.store_value_satang ?? 0), redeemedAt,
});

export const toRoute = (r: Raw, lang: Lang, redeemed: Record<string, string> = {}): PassRoute => ({
  id: String(r.id), slug: String(r.slug), city: String(r.city ?? ''), area: String(r.area ?? ''),
  vibe: r.vibe as Vibe, kind: r.kind === 'half' ? 'half' : 'full',
  title: pick(r, 'title', lang), blurb: pick(r, 'blurb', lang),
  heroUrl: safeUrl(r.hero_url),
  priceSatang: Number(r.price_satang ?? 0), storeValueSatang: Number(r.store_value_satang ?? 0),
  validDays: Number(r.valid_days ?? 30),
  stops: [...(r.stops ?? [])].sort((a: Raw, b: Raw) => a.position - b.position).map((s: Raw) => toStop(s, lang, redeemed[String(s.id)] ?? null)),
});

/** The static sample as a PassRoute — the first paint of a prerendered pass page. */
export const sampleRoute = (lang: Lang): PassRoute => toRoute(SAMPLE_ROUTE, lang);

const toWallet = (w: Raw, lang: Lang): PassWallet => {
  const redeemed: Record<string, string> = {};
  for (const r of w.redeemed ?? []) redeemed[String(r.stop_id)] = String(r.redeemed_at);
  const o = w.order ?? {};
  return {
    order: {
      id: String(o.id), ref: typeof o.ref === 'string' && o.ref ? o.ref : null, status: (o.status ?? 'pending') as OrderStatus, buyerName: o.buyer_name ?? null, locale: o.locale === 'th' ? 'th' : 'en',
      validFrom: o.valid_from ?? null, expiresAt: o.expires_at ?? null, amountSatang: Number(o.amount_satang ?? 0),
    },
    route: toRoute(w.route, lang, redeemed),
    notes: (w.notes ?? []).map((n: Raw) => ({ stopId: String(n.stop_id), body: String(n.body) })),
  };
};

const errorCode = (data: Raw | null, error: unknown): PassErrorCode =>
  typeof data?.error === 'string' ? asCode(data.error) : error ? 'network' : 'unknown';

/* ------------------------------------------------------------------- API */

export async function fetchRoute(slug: string, lang: Lang): Promise<PassRoute | null> {
  if (isMock()) return sampleRoute(lang);
  const { data, error } = await rpc('pass_route_public', { p_slug: slug });
  if (error || !data || !data.id) return null;
  return toRoute(data, lang);
}

const WALLET_CACHE = 'routte_wallet_cache_';
const readWalletCache = (token: string): Raw | null => { try { const v = localStorage.getItem(WALLET_CACHE + token); return v ? (JSON.parse(v) as Raw) : null; } catch { return null; } };
const writeWalletCache = (token: string, raw: Raw | null) => {
  try { if (raw) localStorage.setItem(WALLET_CACHE + token, JSON.stringify(raw)); else localStorage.removeItem(WALLET_CACHE + token); } catch { /* private mode / quota */ }
};

export async function fetchWallet(token: string, lang: Lang): Promise<PassResult<PassWallet>> {
  if (isMock()) return { ok: true, data: toWallet(mockWalletRaw(), lang) };
  const { data, error } = await rpc('pass_wallet', { p_token: token });
  if (error) {
    // No signal (a basement café, a tunnel): show the last copy of this pass this device saw, so the wallet still opens.
    const cached = readWalletCache(token);
    return cached ? { ok: true, data: toWallet(cached, lang) } : fail('network');
  }
  if (!data || !data.route) { writeWalletCache(token, null); return fail('not_found'); } // null = no such order
  writeWalletCache(token, data);
  return { ok: true, data: toWallet(data, lang) };
}

export async function redeemStart(token: string, stopId: string): Promise<PassResult<RedeemStart>> {
  if (isMock()) {
    const s = readMock();
    if (s.redeemed[stopId]) return fail('already_redeemed');
    const code = String(100000 + Math.floor(Math.random() * 900000));
    const expiresAt = Date.now() + 90_000;
    s.code = { stopId, code, expiresAt };
    writeMock(s);
    return { ok: true, data: { code, expiresAt } };
  }
  const { data, error } = await rpc('pass_redeem_start', { p_token: token, p_stop_id: stopId });
  if (error || !data || data.error || !data.code) return fail(errorCode(data, error));
  const expiresAt = data.expires_at ? new Date(String(data.expires_at)).getTime() : Date.now() + 90_000;
  return { ok: true, data: { code: String(data.code), expiresAt } };
}

export async function redeemConfirm(token: string, stopId: string, code: string): Promise<PassResult<null>> {
  if (isMock()) {
    const s = readMock();
    if (!s.code || s.code.stopId !== stopId || s.code.code !== code || Date.now() > s.code.expiresAt) return fail('code_invalid_or_expired');
    s.redeemed[stopId] = new Date().toISOString();
    delete s.code;
    writeMock(s);
    return { ok: true, data: null };
  }
  const { data, error } = await rpc('pass_redeem_confirm', { p_token: token, p_stop_id: stopId, p_code: code });
  return !error && data?.ok ? { ok: true, data: null } : fail(errorCode(data, error));
}

export async function addGuestbookNote(token: string, stopId: string, body: string): Promise<PassResult<null>> {
  const text = body.trim().slice(0, 280);
  if (!text) return fail('unknown');
  if (isMock()) {
    const s = readMock();
    if (!s.redeemed[stopId]) return fail('not_redeemed');
    s.notes[stopId] = text;
    writeMock(s);
    return { ok: true, data: null };
  }
  const { data, error } = await rpc('pass_guestbook_add', { p_token: token, p_stop_id: stopId, p_body: text });
  return !error && data?.ok ? { ok: true, data: null } : fail(errorCode(data, error));
}

/* ------------------------------------------------------------ attribution */

const REF_KEY = 'routte_pass_ref';
/** First-touch window for a partner code. */
export const REF_WINDOW_DAYS = 30;

/**
 * Partner attribution (hotel, creator, OTA): the **first** `?ref=` seen starts a 30-day window, and later links inside it don't
 * replace it (first touch wins; a new link only counts once the window has lapsed). Called on every page load, not just pass
 * pages, so a guest who lands on the home page from a hotel card and buys a week later is still attributed.
 */
export function captureRef(now = Date.now()): string | null {
  try {
    let cur: { code: string; ts: number } | null = null;
    const stored = localStorage.getItem(REF_KEY);
    try { cur = JSON.parse(stored || 'null'); } catch {
      // The Vite site used to store the bare code: keep it, and start its window now.
      if (stored && /^[a-z0-9-]+$/.test(stored)) { cur = { code: stored, ts: now }; localStorage.setItem(REF_KEY, JSON.stringify(cur)); }
    }
    if (cur && (typeof cur.code !== 'string' || now - cur.ts > REF_WINDOW_DAYS * 864e5)) cur = null;
    const q = new URLSearchParams(window.location.search).get('ref');
    const clean = q?.trim().toLowerCase().slice(0, 40);
    if (!cur && clean && /^[a-z0-9-]+$/.test(clean)) {
      cur = { code: clean, ts: now };
      localStorage.setItem(REF_KEY, JSON.stringify(cur));
    }
    return cur?.code ?? null;
  } catch { return null; }
}
export const passRef = (): string | null => captureRef();

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Starts Stripe Checkout as a guest (POST pass-checkout {slug, email, name, locale, ref} → {url}).
 * Success lands on /pass/w/<token>?paid=1; cancel returns to the sales page.
 */
export async function startCheckout(input: { slug: string; email: string; name?: string; lang: Lang }): Promise<PassResult<{ url: string }>> {
  if (isMock()) return { ok: true, data: { url: passLink('/pass/w/mock-token?paid=1') } };
  let res: Awaited<ReturnType<Awaited<ReturnType<typeof client>>['functions']['invoke']>>;
  try {
    res = await (await client()).functions.invoke('pass-checkout', {
      body: { slug: input.slug, email: input.email.trim(), name: input.name?.trim() || undefined, locale: input.lang === 'th' ? 'th' : 'en', ref: passRef() ?? undefined },
    });
  } catch { return fail('network'); }
  const url = res.data?.url;
  if (!res.error && typeof url === 'string') return { ok: true, data: { url } };
  // A non-2xx reply carries { error, code } in the response body.
  try {
    const body = res.error?.context ? await res.error.context.json() : null;
    return fail(asCode(body?.code ?? body?.error));
  } catch { return fail(res.error ? 'network' : 'unknown'); }
}

/* ------------------------------------------------------------------ utils */

/** Money is integer satang everywhere; format it once, here: 129000 → ฿1,290. */
export const thb = (satang: number): string => {
  const baht = satang / 100;
  return `฿${baht.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
};

export const VIBE_KEYS: Vibe[] = ['slow_architectural', 'heritage_local', 'craft_zero_proof'];

/** The pass events the backend records through track_pass_event; all but pass_buy_click need the wallet token. */
type GuestPassEvent = 'pass_buy_click' | 'pass_redeem_started' | 'pass_redeemed' | 'pass_wallet_opened' | 'pass_redeem_failed';

/** Server-checked and rate-limited; the server adds order_id from the token. Never sends anything for the sample. */
export const trackGuestPass = (event: GuestPassEvent, props: Record<string, string | number> = {}, token?: string) => {
  if (isMock()) return;
  import('@/lib/analytics')
    .then(async ({ eventContext }) => { await rpc('track_pass_event', { p_name: event, p_props: { ...eventContext(), ...props }, p_wallet_token: token ?? null }); })
    .catch(() => { /* telemetry never blocks UX */ });
};

/** The other pass funnel events (not accepted by track_pass_event). Not in the shared AnalyticsEvent union (src/lib is PM-owned), so cast here; loaded on demand. */
export const trackPass = (event: `pass_${string}`, props?: Record<string, string | number | boolean | undefined>) => {
  import('@/lib/analytics').then(({ track }) => track(event as Parameters<typeof track>[0], props as never)).catch(() => {});
};

/** "Email me when it opens": the app's existing waitlist (join_waitlist), tagged with the pass it was left on. */
export async function joinPassWaitlist(email: string, slug: string): Promise<PassResult<null>> {
  if (isMock()) return { ok: true, data: null };
  const { data, error } = await rpc('join_waitlist', { p_email: email.trim(), p_platform: 'web', p_ref: `pass:${slug}`.slice(0, 60) });
  if (error) return fail('network');
  if (data?.ok) return { ok: true, data: null };
  return fail(data?.reason === 'rate_limited' ? 'too_many' : 'unknown');
}

/** "Send my link again": pass_resend_link(p_email) always answers ok (it never reveals whether the email has a pass). */
export async function resendPassLink(email: string): Promise<PassResult<null>> {
  if (isMock()) return { ok: true, data: null };
  const { error } = await rpc('pass_resend_link', { p_email: email.trim() });
  return error ? fail('network') : { ok: true, data: null };
}

/** The partner's display name for a ref code, via partner_public(p_ref) → name (text, or { name }). null when unknown or the RPC isn't deployed. */
export async function partnerName(ref: string): Promise<string | null> {
  if (isMock()) return ref === 'hotel-demo' ? 'Demo Hotel' : null;
  try {
    const { data, error } = await rpc('partner_public', { p_ref: ref });
    if (error || data == null) return null;
    const v = typeof data === 'string' ? data : (data as Raw).name;
    return typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : null;
  } catch { return null; }
}
