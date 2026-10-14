// Small auth helpers shared by the edge functions.
//
//   safeEqual(a, b)        — constant-time string compare for shared secrets
//   hasSecret(req, h, env) — "does header h carry the secret in env var env?"
//                            (fails closed when the env var is unset)
//   requireUser(req)       — a signature-VERIFIED signed-in user, or a 401
//   isAdmin(userId)        — user_roles lookup with the service role
//
// has_role() pins _user_id to auth.uid(), so calling it with the service-role
// client (no auth.uid()) always answers false. Check admin through isAdmin()
// below, which reads user_roles directly.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const enc = new TextEncoder();

/** Constant-time compare: the time taken never depends on where the strings differ. */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = enc.encode(a ?? '');
  const y = enc.encode(b ?? '');
  // Length is folded into the result rather than returned early, and the loop
  // always runs over the longer input.
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** True when header `header` equals the secret held in env var `envName`. Unset secret → false. */
export function hasSecret(req: Request, header: string, envName: string): boolean {
  const secret = Deno.env.get(envName);
  if (!secret) return false;
  return safeEqual(req.headers.get(header), secret);
}

const unauthorized = () =>
  new Response(JSON.stringify({ error: 'Unauthorized', code: 'sign_in' }), {
    status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

/**
 * The caller as a verified user. The gateway's verify_jwt only proves the
 * token is ours — the public anon key passes it too — so anything that spends
 * money per call must also ask Auth who the token belongs to.
 */
export async function requireUser(req: Request): Promise<{ userId: string; response?: undefined } | { userId?: undefined; response: Response }> {
  const tok = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!tok || tok.split('.').length !== 3 || !url || !key) return { response: unauthorized() };
  try {
    const { data: { user } } = await createClient(url, key).auth.getUser(tok);
    if (user?.id) return { userId: user.id };
  } catch { /* fall through */ }
  return { response: unauthorized() };
}

/** Admin check that works from the service role (see the note at the top). */
// deno-lint-ignore no-explicit-any
export async function isAdmin(svc: any, userId: string): Promise<boolean> {
  const { data } = await svc.from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin').maybeSingle();
  return !!data;
}
