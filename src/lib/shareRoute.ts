// Public route sharing — snapshots a generated route into shared_routes and
// returns a routte.to/r/<id> link anyone can open without an account.
import { supabase } from '@/integrations/supabase/client';
import type { GeneratedRoute } from '@/data/mockData';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);

/** Snapshot the route and return a public share URL (null on failure). */
export async function createRouteShareLink(route: GeneratedRoute): Promise<string | null> {
  try {
    const { data, error } = await rpc('share_route', {
      p_name: route.name,
      p_city: route.city,
      p_payload: route,
    });
    if (error || !data?.ok || !data?.id) return null;
    // Always share the canonical public origin — a link minted inside the
    // native app must not point at capacitor://localhost.
    return `https://routte.to/r/${data.id}`;
  } catch {
    return null;
  }
}

export interface SharedRouteView {
  name: string;
  city: string;
  payload: GeneratedRoute;
  views: number;
  createdAt: string;
}

/** Fetch a shared route by id — works for anonymous visitors. */
export async function fetchSharedRoute(id: string): Promise<SharedRouteView | null> {
  try {
    const { data, error } = await rpc('get_shared_route', { p_id: id });
    if (error || !data?.ok) return null;
    return {
      name: data.name,
      city: data.city,
      payload: data.payload as GeneratedRoute,
      views: data.views ?? 0,
      createdAt: data.created_at,
    };
  } catch {
    return null;
  }
}
