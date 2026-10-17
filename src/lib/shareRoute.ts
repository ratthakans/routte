// Public route sharing — snapshots a generated route into shared_routes and
// returns a routte.to/r/<id> link anyone can open without an account.
import { supabase } from '@/integrations/supabase/client';
import type { GeneratedRoute, RouteStop } from '@/data/mockData';
import { isSampleLocation } from '@/lib/cities';
import { placeText, placeFacts, cleanFacts, type PlaceFacts } from '@/lib/experience';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const PROJECT_ID = import.meta.env.VITE_SUPABASE_PROJECT_ID as string | undefined;
const TRUSTED_PHOTO_HOST = (() => {
  try {
    if (SUPABASE_URL) return new URL(SUPABASE_URL).host;
  } catch { /* fall through */ }
  return PROJECT_ID ? `${PROJECT_ID}.supabase.co` : '';
})();
// Our photo proxy and our public storage — the only images a shared page shows.
const TRUSTED_PHOTO_PATHS = ['/functions/v1/place-photo', '/storage/v1/object/public/'];

/**
 * A stop photo only if it is one the app itself serves; anything else in a
 * payload (old links, a hand-made one) is dropped and the stock image used.
 */
export function trustedPhotoUrl(url: unknown): string | undefined {
  if (typeof url !== 'string' || !TRUSTED_PHOTO_HOST) return undefined;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.host !== TRUSTED_PHOTO_HOST) return undefined;
    return TRUSTED_PHOTO_PATHS.some((p) => u.pathname.startsWith(p)) ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** A sample Routte stays in the app — its places aren't real. */
export const isShareableRoute = (route: Pick<GeneratedRoute, 'city'>): boolean => !isSampleLocation(route.city);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown, max = 600): string | undefined =>
  typeof v === 'string' && v.trim() ? v.slice(0, max) : undefined;

/** What a shared stop shows, and nothing else. */
export type SharedStop = Pick<RouteStop, 'id' | 'name' | 'time' | 'category' | 'imageQuery'> &
  Partial<Pick<RouteStop, 'chapterTitle' | 'why' | 'photoUrl'>> & {
    /** set on interim stops (no local story): the page shows `facts`, never prose */
    textOrigin?: 'interim';
    /** plain facts for an interim stop; present on every interim stop of a new link */
    facts?: PlaceFacts;
  };
export interface SharedRoutePayload {
  name: string;
  concept?: string;
  city: string;
  daypart?: GeneratedRoute['daypart'];
  stops: SharedStop[];
}

/**
 * The public snapshot of a Routte: name, concept, city and each stop's display
 * line. No coordinates, timings, persona, saved ids or the member's brief — a
 * link anyone can open must not carry anything about who made it.
 */
export function toSharePayload(route: GeneratedRoute): SharedRoutePayload {
  return {
    name: str(route.name, 200) ?? '',
    concept: str(route.concept),
    city: str(route.city, 120) ?? '',
    daypart: route.daypart,
    stops: (route.stops || []).map((s, i) => {
      const text = placeText(s);
      const own = text.show ? str(s.activity || s.description) : undefined;
      return {
        // A catalogue venue keeps its poi id (the image seed); anything else is positional.
        id: typeof s.id === 'string' && UUID.test(s.id) ? s.id : `s${i + 1}`,
        name: str(s.name, 200) ?? '',
        time: str(s.time, 20) ?? '',
        category: str(s.category, 60) ?? '',
        imageQuery: str(s.imageQuery, 80) ?? '',
        chapterTitle: str(s.chapterTitle, 200),
        // The one line the shared page shows: the place's own text when a local
        // stands behind it, otherwise why Routte picked it. An interim stop
        // carries its facts instead of any description.
        why: own ?? str(s.why),
        // "Hours today" is left out: a link is opened on other days.
        ...(!text.show && (s.facts || text.interim) ? { textOrigin: 'interim' as const, facts: cleanFacts({ ...placeFacts(s), hours: undefined, hoursToday: undefined }) ?? {} } : {}),
        photoUrl: trustedPhotoUrl(s.photoUrl),
      };
    }),
  };
}

/** Snapshot the route and return a public share URL (null on failure). */
export async function createRouteShareLink(route: GeneratedRoute): Promise<string | null> {
  if (!isShareableRoute(route)) return null;
  try {
    const payload = toSharePayload(route);
    const { data, error } = await rpc('share_route', {
      p_name: payload.name,
      p_city: payload.city,
      p_payload: payload,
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
