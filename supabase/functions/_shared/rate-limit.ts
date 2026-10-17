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

// ---------- Opening hours ----------
// The parser lives in hours.ts (pure, unit-tested); re-exported here for the
// functions that already import it from this file.
export { bangkokWallClock, hoursAt, hoursTodayText, openDuring, openForStay, parseOpenStatus, parseWeeklyHours } from './hours.ts';
export type { HoursCheck } from './hours.ts';
