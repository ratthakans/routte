// Shared sliding-window rate limiter backed by public.rate_limits
// Usage:
//   const auth = await requireUser(req);            // _shared/auth.ts
//   if (auth.response) return auth.response;
//   const rl = await checkRateLimit(req, { name: 'generate-route', userId: auth.userId, userMax: 30, ipMax: 60, windowSec: 60 });
//   if (!rl.ok) return rl.response;
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

interface Opts {
  name: string;
  /**
   * The caller's VERIFIED user id (from auth.getUser). The per-user bucket is
   * only used when this is passed: a `sub` decoded from an unverified token
   * can be anything, which made the per-user limit something a caller chose.
   */
  userId?: string | null;
  userMax?: number;
  ipMax?: number;
  /** Count only the user bucket — for a second, user-keyed check after an IP-only one. */
  userOnly?: boolean;
  windowSec?: number;
}

export interface RateLimitResult {
  ok: boolean;
  response?: Response;
  userId: string | null;
  ip: string;
}

/**
 * The caller's IP as the platform saw it.
 *
 * Supabase serves every function from behind Cloudflare, which sets
 * cf-connecting-ip itself and overwrites any value a client sends — so it is
 * the one header here a caller can't choose (it is present in the gateway's
 * edge logs). x-real-ip is the same idea from the proxy. Only when neither is
 * there do we fall back to x-forwarded-for, and then to its RIGHTMOST entry:
 * the left of that list is whatever the client wrote, so taking it (as this
 * used to) let one caller rotate through as many IP buckets as they liked.
 */
export function clientIp(req: Request): string {
  const cf = req.headers.get('cf-connecting-ip')?.trim();
  if (cf) return cf;
  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real;
  const xff = (req.headers.get('x-forwarded-for') || '').split(',').map((s) => s.trim()).filter(Boolean);
  return xff[xff.length - 1] || 'unknown';
}

export async function checkRateLimit(req: Request, opts: Opts): Promise<RateLimitResult> {
  const userMax = opts.userMax ?? 30;
  const ipMax = opts.ipMax ?? 60;
  const windowSec = opts.windowSec ?? 60;

  const userId = opts.userId ?? null;
  const ip = clientIp(req);

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
  const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!SUPABASE_URL || !SERVICE_ROLE) return { ok: true, userId, ip };
  const db = createClient(SUPABASE_URL, SERVICE_ROLE);

  const keys: Array<{ key: string; max: number }> = opts.userOnly ? [] : [
    { key: `${opts.name}:ip:${ip}`, max: ipMax },
  ];
  if (userId) keys.push({ key: `${opts.name}:user:${userId}`, max: userMax });

  for (const k of keys) {
    const { data, error } = await db.rpc('consume_rate_limit', {
      _key: k.key, _max: k.max, _window_seconds: windowSec,
    });
    if (error) {
      console.warn(`[rate-limit] rpc failed for ${k.key}:`, error.message);
      continue; // fail-open on infra errors
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (row && row.allowed === false) {
      const resetAt = row.reset_at || new Date(Date.now() + windowSec * 1000).toISOString();
      const retryAfter = Math.max(1, Math.ceil((new Date(resetAt).getTime() - Date.now()) / 1000));
      return {
        ok: false,
        userId,
        ip,
        response: new Response(
          JSON.stringify({ error: 'Rate limit exceeded', retryAfter, scope: k.key.split(':')[1] }),
          {
            status: 429,
            headers: {
              ...corsHeaders,
              'Content-Type': 'application/json',
              'Retry-After': String(retryAfter),
              'X-RateLimit-Reset': resetAt,
            },
          },
        ),
      };
    }
  }
  return { ok: true, userId, ip };
}

// ---------- Opening hours parser ----------
// Accepts free-form strings like:
//   "08:00-17:00"
//   "Mon-Sun 09:00-22:00"
//   "Mon-Fri 09:00-17:00; Sat-Sun 10:00-14:00"
//   "24 hours" / "24/7"
// Returns whether the POI is open at the given HH:MM on the given day-of-week (0=Sun..6=Sat).
const DOW_MAP: Record<string, number> = {
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
};
const expandDayRange = (raw: string): Set<number> => {
  const out = new Set<number>();
  raw.toLowerCase().split(/,/).forEach((chunk) => {
    const m = chunk.trim().match(/^([a-z]{3})(?:\s*-\s*([a-z]{3}))?$/);
    if (!m) return;
    const a = DOW_MAP[m[1]]; const b = m[2] ? DOW_MAP[m[2]] : a;
    if (a == null || b == null) return;
    let i = a;
    while (true) { out.add(i); if (i === b) break; i = (i + 1) % 7; }
  });
  return out;
};

export interface HoursCheck { openNow: boolean; closesInMin: number | null; isUnknown: boolean }

// The edge runtime is UTC and members are on Bangkok time. `atDate` is a
// Bangkok wall-clock time carried in the UTC fields (see bangkokWallClock).
export const bangkokWallClock = (d: Date = new Date()) => new Date(d.getTime() + 7 * 3600_000);

export function parseOpenStatus(opening: string | null | undefined, atDate: Date = bangkokWallClock()): HoursCheck {
  if (!opening) return { openNow: true, closesInMin: null, isUnknown: true };
  const txt = opening.trim().toLowerCase();
  if (!txt) return { openNow: true, closesInMin: null, isUnknown: true };
  if (/24\s*\/?\s*7|24\s*hours?|always\s+open|open\s+24/.test(txt))
    return { openNow: true, closesInMin: null, isUnknown: false };
  if (/closed/.test(txt) && !/\d/.test(txt)) return { openNow: false, closesInMin: 0, isUnknown: false };

  const dow = atDate.getUTCDay();
  const nowMin = atDate.getUTCHours() * 60 + atDate.getUTCMinutes();
  const blocks = txt.split(/;|\|/).map((s) => s.trim()).filter(Boolean);

  for (const block of blocks) {
    const timeMatch = block.match(/(\d{1,2}):?(\d{2})\s*-\s*(\d{1,2}):?(\d{2})/);
    if (!timeMatch) continue;
    const open = +timeMatch[1] * 60 + +timeMatch[2];
    let close = +timeMatch[3] * 60 + +timeMatch[4];
    if (close <= open) close += 24 * 60; // overnight (e.g. 20:00-02:00)
    const dayPart = block.slice(0, timeMatch.index).trim();
    const days = dayPart ? expandDayRange(dayPart) : null;
    if (days && days.size && !days.has(dow)) continue;
    if (nowMin >= open && nowMin < close) {
      return { openNow: true, closesInMin: close - nowMin, isUnknown: false };
    }
    // overnight check from previous day
    if (close > 24 * 60 && nowMin + 24 * 60 < close && nowMin + 24 * 60 >= open) {
      return { openNow: true, closesInMin: close - (nowMin + 24 * 60), isUnknown: false };
    }
  }
  // Couldn't parse — treat as unknown (don't block)
  if (!/\d{1,2}:?\d{2}\s*-\s*\d{1,2}:?\d{2}/.test(txt)) {
    return { openNow: true, closesInMin: null, isUnknown: true };
  }
  return { openNow: false, closesInMin: 0, isUnknown: false };
}

/**
 * Today's opening hours as a short line for a facts card ("08:30-16:30",
 * "08:00-12:00, 13:00-17:00"), from the engine's hours format
 * ("Mon-Fri 09:00-17:00; Sat 10:00-14:00"). `closed` when the format says
 * nothing about today; null when the hours are unknown or unreadable.
 * `atDate` is a Bangkok wall-clock time (see bangkokWallClock).
 */
export function hoursTodayText(opening: string | null | undefined, atDate: Date = bangkokWallClock()): string | 'closed' | null {
  const txt = (opening || '').trim();
  if (!txt) return null;
  if (/24\s*\/?\s*7|24\s*hours?|always\s+open|open\s+24/i.test(txt)) return '24h';
  const dow = atDate.getUTCDay();
  const today: string[] = [];
  let parsed = 0;
  for (const block of txt.split(/;|\|/).map((s) => s.trim()).filter(Boolean)) {
    const m = block.match(/(\d{1,2}):?(\d{2})\s*-\s*(\d{1,2}):?(\d{2})/);
    if (!m) continue;
    parsed++;
    const dayPart = block.slice(0, m.index).trim();
    const days = dayPart ? expandDayRange(dayPart) : null;
    if (days && days.size && !days.has(dow)) continue;
    today.push(`${m[1].padStart(2, '0')}:${m[2]}-${m[3].padStart(2, '0')}:${m[4]}`);
  }
  if (!parsed) return null;
  return today.length ? today.join(', ') : 'closed';
}
