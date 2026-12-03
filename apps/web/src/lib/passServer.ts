import 'server-only';
// Server-side reads of the public pass catalogue, for the prerendered/ISR pages. The same anon key and RPCs the browser uses.
// Without NEXT_PUBLIC_SUPABASE_* (a local build) every call answers "nothing", and pages fall back to rendering on request.
type Raw = Record<string, unknown>;

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const REVALIDATE_S = 300;

async function rpc(fn: string, args: Raw): Promise<{ ok: boolean; status: number; data: unknown }> {
  if (!URL_ || !KEY) return { ok: false, status: 0, data: null };
  try {
    const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      next: { revalidate: REVALIDATE_S },
    });
    return { ok: res.ok, status: res.status, data: res.ok ? await res.json() : null };
  } catch { return { ok: false, status: 0, data: null }; }
}

/** One live route (pass_route_public) or null. */
export async function getRouteServer(slug: string): Promise<Raw | null> {
  const r = await rpc('pass_route_public', { p_slug: slug });
  return r.ok && r.data && typeof r.data === 'object' && (r.data as Raw).id ? (r.data as Raw) : null;
}

/**
 * The live routes, for the landing picker and for prerendering. Expects pass_routes_public() → an array of route objects
 * (the pass_route_public shape). Until that RPC exists, NEXT_PUBLIC_PASS_SLUGS="slug-a,slug-b" lists the live slugs.
 */
export async function listRoutesServer(): Promise<Raw[]> {
  const all = await rpc('pass_routes_public', {});
  if (all.ok && Array.isArray(all.data)) return all.data as Raw[];
  const slugs = (process.env.NEXT_PUBLIC_PASS_SLUGS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const routes = await Promise.all(slugs.map(getRouteServer));
  return routes.filter((r): r is Raw => !!r);
}
