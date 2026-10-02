// Shared sliding-window rate limiter backed by public.rate_limits
// Usage:
//   const rl = await checkRateLimit(req, { name: 'generate-route', userMax: 30, ipMax: 60, windowSec: 60 });
//   if (!rl.ok) return rl.response;
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

interface Opts {
  name: string;
  userMax?: number;
  ipMax?: number;
  windowSec?: number;
}

export interface RateLimitResult {
  ok: boolean;
  response?: Response;
  userId: string | null;
  ip: string;
}

const parseJwtSub = (auth: string | null): string | null => {
  try {
    const tok = (auth || '').replace(/^Bearer\s+/i, '');
    if (!tok || tok.split('.').length !== 3) return null;
    const payload = JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload?.sub ? String(payload.sub) : null;
  } catch { return null; }
};

export async function checkRateLimit(req: Request, opts: Opts): Promise<RateLimitResult> {
  const userMax = opts.userMax ?? 30;
  const ipMax = opts.ipMax ?? 60;
  const windowSec = opts.windowSec ?? 60;

  const userId = parseJwtSub(req.headers.get('Authorization'));
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
  const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!SUPABASE_URL || !SERVICE_ROLE) return { ok: true, userId, ip };
  const db = createClient(SUPABASE_URL, SERVICE_ROLE);

  const keys: Array<{ key: string; max: number }> = [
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
