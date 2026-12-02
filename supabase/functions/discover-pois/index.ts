// Discover POIs — live Google Places (New) search filtered to the requested city.
// Returns up to `limit` items per category (default 24), with photos via the
// place-photo proxy so browsers can render them without a Google key.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { checkRateLimit } from '../_shared/rate-limit.ts';
import { memberGate, requireUser } from '../_shared/auth.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { gmapsFetch } from '../_shared/google-maps.ts';

type Category = 'places' | 'food' | 'activities';

const QUERIES: Record<Category, string[]> = {
  places: ['top tourist attractions in', 'famous temples in', 'best viewpoints in', 'museums in', 'landmarks in'],
  food: ['best cafes in', 'popular restaurants in', 'street food in', 'rooftop bars in'],
  activities: ['things to do in', 'markets in', 'parks in', 'workshops in', 'nightlife in'],
};

// City -> rough usable radius (meters). Falls back to 25km.
const DEFAULT_RADIUS = 25_000;

interface PlaceItem {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rating: number;
  reviews: number;
  photoUrl?: string;
  address?: string;
  openingHours?: string;
  category: string;
  primaryType?: string;
  priceLevel?: string;
  googleMapsUrl?: string;
  distanceMeters?: number;
}

const PRICE_MAP: Record<string, string> = {
  PRICE_LEVEL_FREE: 'Free',
  PRICE_LEVEL_INEXPENSIVE: '$',
  PRICE_LEVEL_MODERATE: '$$',
  PRICE_LEVEL_EXPENSIVE: '$$$',
  PRICE_LEVEL_VERY_EXPENSIVE: '$$$$',
};

function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function geocodeCity(city: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const res = await gmapsFetch(`/maps/api/geocode/json?address=${encodeURIComponent(city)}`);
    const data = await res.json();
    const loc = data?.results?.[0]?.geometry?.location;
    return loc ? { lat: loc.lat, lng: loc.lng } : null;
  } catch {
    return null;
  }
}

async function searchText(
  q: string,
  bias: { lat: number; lng: number; radius: number } | null,
): Promise<PlaceItem[]> {
  try {
    const body: any = { textQuery: q, maxResultCount: 20, languageCode: 'en' };
    if (bias) {
      body.locationBias = {
        circle: {
          center: { latitude: bias.lat, longitude: bias.lng },
          radius: Math.min(50_000, bias.radius),
        },
      };
    }
    const res = await gmapsFetch(`/places/v1/places:searchText`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.primaryType,places.regularOpeningHours,places.photos,places.priceLevel,places.googleMapsUri',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      console.warn('places searchText failed', res.status, await res.text());
      return [];
    }
    const data = await res.json();
    const places = data?.places || [];
    return places
      .filter((p: any) => p?.location?.latitude && p?.location?.longitude)
      .map((p: any): PlaceItem => {
        const photoName = p.photos?.[0]?.name as string | undefined;
        return {
          id: p.id,
          name: p.displayName?.text || 'Unnamed',
          lat: p.location.latitude,
          lng: p.location.longitude,
          rating: p.rating || 0,
          reviews: p.userRatingCount || 0,
          // Return the raw photo name (e.g. "places/{id}/photos/{ref}").
          // Frontend rewrites to /functions/v1/place-photo via resolvePhotoUrl.
          photoUrl: photoName
            ? `https://places.googleapis.com/v1/${photoName}/media`
            : undefined,
          address: p.formattedAddress,
          openingHours: p.regularOpeningHours?.weekdayDescriptions?.slice(0, 2).join(' / '),
          category: p.primaryType?.replace(/_/g, ' ') || 'place',
          primaryType: p.primaryType,
          priceLevel: p.priceLevel ? PRICE_MAP[p.priceLevel] : undefined,
          googleMapsUrl: p.googleMapsUri,
        };
      });
  } catch (e) {
    console.warn('searchText error', q, (e as Error).message);
    return [];
  }
}

function rank(items: PlaceItem[]): PlaceItem[] {
  return [...items].sort((a, b) => {
    const sa = (a.rating || 0) * Math.log(1 + (a.reviews || 0));
    const sb = (b.rating || 0) * Math.log(1 + (b.reviews || 0));
    return sb - sa;
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // Each call spends on Google Maps; the public key alone must not be a way
  // to run up that bill.
  // Signed-in members only: verify_jwt lets the public anon key through, and
  // that key ships in every bundle.
  const auth = await requireUser(req);
  if (auth.response) return auth.response;
  const closed = await memberGate(req);
  if (closed) return closed;
  const rl = await checkRateLimit(req, { name: 'discover-pois', userId: auth.userId, userMax: 20, ipMax: 40, windowSec: 60 });
  if (!rl.ok && rl.response) return rl.response;

  try {
    const body = await req.json();
    const city: string = (body?.city || '').toString().trim();
    const exploreCategory: Category = (body?.exploreCategory || 'places') as Category;
    const limit: number = Math.min(50, Math.max(6, body?.limit || 24));
    const near = body?.near && typeof body.near.lat === 'number' && typeof body.near.lng === 'number'
      ? { lat: body.near.lat as number, lng: body.near.lng as number }
      : null;

    if (!city) {
      return new Response(JSON.stringify({ error: 'city required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ---------- Cache (24h TTL, snapped to ~1km grid when near present) ----------
    // 24h (was 1h): what Google lists for a city category barely moves in a
    // day, and every miss is several paid Text Search calls.
    const SUPABASE_URL_C = Deno.env.get('SUPABASE_URL');
    const SERVICE_ROLE_C = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const cacheClient = SUPABASE_URL_C && SERVICE_ROLE_C ? createClient(SUPABASE_URL_C, SERVICE_ROLE_C) : null;
    const nearGrid = near ? `${near.lat.toFixed(2)},${near.lng.toFixed(2)}` : '';
    const cacheKey = `dp:v1:${city.toLowerCase()}:${exploreCategory}:${limit}:${nearGrid}`;
    if (cacheClient) {
      try {
        const { data: cached } = await cacheClient
          .from('discover_cache')
          .select('payload')
          .eq('cache_key', cacheKey)
          .gt('expires_at', new Date().toISOString())
          .maybeSingle();
        if (cached?.payload) {
          return new Response(JSON.stringify({ ...cached.payload, _cached: true }), {
            status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
      } catch { /* ignore */ }
    }

    // Prefer real user GPS as bias center; only geocode the city if no GPS was sent.
    const center = near ?? (await geocodeCity(city));
    const radius = near ? 10_000 : DEFAULT_RADIUS;
    const bias = center ? { lat: center.lat, lng: center.lng, radius } : null;
    const queries = (QUERIES[exploreCategory] || QUERIES.places).map((q) => `${q} ${city}`);

    const batches = await Promise.all(queries.map((q) => searchText(q, bias)));

    // De-dupe by place_id
    const merged = new Map<string, PlaceItem>();
    for (const arr of batches) {
      for (const p of arr) {
        if (!merged.has(p.id)) merged.set(p.id, p);
      }
    }

    let all = Array.from(merged.values());

    if (center) {
      const maxDist = radius * 3;
      all = all
        .map((p) => ({ ...p, distanceMeters: haversine(center, { lat: p.lat, lng: p.lng }) }))
        .filter((p) => (p.distanceMeters ?? 0) <= maxDist);
    }

    const ranked = rank(all).slice(0, limit);
    const fallback = ranked.length === 0;
    const payload = { items: ranked, city, exploreCategory, count: ranked.length, center, fallback };

    // Fire-and-forget cache write (skip if empty)
    if (cacheClient && !fallback) {
      cacheClient.from('discover_cache').upsert({
        cache_key: cacheKey,
        city,
        payload: payload as any,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      }).then(() => {}, () => {});
    }

    return new Response(JSON.stringify(payload), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.warn('discover-pois error', String(e));
    return new Response(JSON.stringify({ error: 'unavailable', items: [], fallback: true }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
