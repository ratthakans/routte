// swap-stop — replacement places of the same kind near a given point (Swap,
// Add a stop, the stop sheet's alternatives).
//
// Routte's own places first, Google only as a top-up (same rule as
// generate-route step 2): active, curated (`curation_status = 'ready'`) pois
// near the point come first; Google Places fills in only while fewer than
// MIN_OWN of ours are near, and never when OWN_POIS_ONLY=1.
//
// The sample catalogue stays apart, both ways: a sample Routte (its stops are
// source='demo' venues, or the client says the city is "Demo …") only ever
// gets sample venues and never Google, and a real Routte never gets a sample
// venue.
//
// Response shape is unchanged: { candidates: [{ placeId, name, type,
// primaryType, category, lat, lng, rating, reviews, address, photoUrl }] }.
// A catalogue venue's placeId is `db:<uuid>`, as everywhere else in the app.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { checkRateLimit } from '../_shared/rate-limit.ts';
import { memberGate, requireUser } from '../_shared/auth.ts';
import { gmapsFetch } from '../_shared/google-maps.ts';

const TYPE_GROUPS: Record<string, string[]> = {
  public: ['tourist_attraction', 'park', 'museum', 'art_gallery', 'hindu_temple', 'church'],
  commercial: ['restaurant', 'cafe', 'bar', 'shopping_mall'],
};

const TRANSPORT_RADIUS: Record<string, number> = {
  walk: 1500,
  motorbike: 8000,
  car: 20000,
};

const MAX_RESULTS = 8;
// Fewer of our own than this near the point → Google tops up (unless OWN_POIS_ONLY=1).
const MIN_OWN = 4;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const metersBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // Signed-in members only: verify_jwt lets the public anon key through, and
  // that key ships in every bundle. Each Google top-up costs money.
  const auth = await requireUser(req);
  if (auth.response) return auth.response;
  const closed = await memberGate(req);
  if (closed) return closed;
  const rl = await checkRateLimit(req, { name: 'swap-stop', userId: auth.userId, userMax: 20, ipMax: 40, windowSec: 60 });
  if (!rl.ok && rl.response) return rl.response;

  try {
    const body = await req.json().catch(() => ({}));
    const { lat, lng, type, transport = 'walk' } = body ?? {};
    const excludeIds: string[] = (Array.isArray(body?.excludeIds) ? body.excludeIds : [])
      .filter((v: unknown) => typeof v === 'string').slice(0, 60);
    if (typeof lat !== 'number' || typeof lng !== 'number') return json({ error: 'lat & lng required' }, 400);

    const group: 'public' | 'commercial' = type === 'commercial' ? 'commercial' : 'public';
    const radius = TRANSPORT_RADIUS[transport as string] ?? 1500;
    const here = { lat, lng };
    const excludeDb = new Set(excludeIds.filter((k) => k.startsWith('db:')).map((k) => k.slice(3)).filter((k) => UUID.test(k)));
    const excludeOther = new Set(excludeIds.filter((k) => !k.startsWith('db:')));

    const url = Deno.env.get('SUPABASE_URL')!;
    const svc = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    // Sample or real? The route's own stops say so (a sample Routte is made
    // only of source='demo' venues); a client may also pass the city.
    let sample = typeof body?.city === 'string' && /^demo\s/i.test(body.city.trim());
    if (!sample && excludeDb.size) {
      const { data: mine } = await svc.from('pois').select('id').in('id', [...excludeDb]).eq('source', 'demo').limit(1);
      sample = (mine || []).length > 0;
    }

    // ---------- Our own places ----------
    // A bounding box narrows the read; the exact distance is checked below.
    const dLat = radius / 111_320;
    const dLng = radius / (111_320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    let q = svc.from('pois')
      .select('id,name,type,category,lat,lng,rating,reviews,address,photo_url,place_id,story,host_name,source')
      .eq('is_active', true).eq('curation_status', 'ready').eq('type', group)
      .gte('lat', lat - dLat).lte('lat', lat + dLat)
      .gte('lng', lng - dLng).lte('lng', lng + dLng)
      .limit(200);
    q = sample ? q.eq('source', 'demo') : q.or('source.is.null,source.neq.demo');
    const { data: rows, error: dbErr } = await q;
    if (dbErr) console.warn('swap-stop pois read failed', dbErr.message);

    let own = ((rows || []) as any[])
      .filter((r) => typeof r.lat === 'number' && typeof r.lng === 'number' && !excludeDb.has(r.id))
      .map((r) => ({ r, d: metersBetween(here, { lat: r.lat, lng: r.lng }) }))
      .filter((x) => x.d <= radius);

    // A venue that is full for today (its own cap) or paused is someone
    // else's turn — same rule the engine follows.
    if (own.length) {
      try {
        const { data: ex } = await svc.rpc('routte_exposure', { p_ids: own.map((x) => x.r.id) });
        const full = new Set(((ex || []) as any[]).filter((e) => e.is_full).map((e) => e.poi_id));
        own = own.filter((x) => !full.has(x.r.id));
      } catch { /* an unreadable count never blocks a swap */ }
    }

    // Local knowledge first, then nearest.
    const knows = (r: any) => (r.story ? 1 : 0) + (r.host_name ? 1 : 0);
    own.sort((a, b) => (knows(b.r) - knows(a.r)) || (a.d - b.d));

    const candidates: any[] = own.slice(0, MAX_RESULTS).map(({ r }) => ({
      placeId: `db:${r.id}`,
      name: r.name || 'Unnamed',
      type: group,
      primaryType: r.category || (group === 'commercial' ? 'restaurant' : 'tourist_attraction'),
      category: (r.category || '').replace(/_/g, ' '),
      lat: r.lat,
      lng: r.lng,
      rating: r.rating != null ? Number(r.rating) : null,
      reviews: r.reviews ?? null,
      address: r.address || undefined,
      photoUrl: r.photo_url || undefined,
    }));

    // ---------- Google top-up ----------
    const ownOnly = Deno.env.get('OWN_POIS_ONLY') === '1' || sample;
    if (!ownOnly && candidates.length < MIN_OWN) {
      const known = new Set(((rows || []) as any[]).map((r) => r.place_id).filter(Boolean));
      try {
        const res = await gmapsFetch(`/places/v1/places:searchNearby`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-FieldMask':
              'places.id,places.displayName,places.primaryType,places.location,places.rating,places.userRatingCount,places.photos,places.formattedAddress',
          },
          body: JSON.stringify({
            includedTypes: TYPE_GROUPS[group],
            maxResultCount: 12,
            rankPreference: 'POPULARITY',
            locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius } },
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          // Google's body stays in the logs; it is not the caller's business.
          console.warn('swap-stop places error', res.status, JSON.stringify(data).slice(0, 300));
        } else {
          for (const p of (data?.places || []) as any[]) {
            if (candidates.length >= MAX_RESULTS) break;
            if (excludeOther.has(p.id) || known.has(p.id)) continue;
            candidates.push({
              placeId: p.id,
              name: p.displayName?.text || 'Unnamed',
              type: group,
              primaryType: p.primaryType || '',
              category: (p.primaryType || '').replace(/_/g, ' '),
              lat: p.location?.latitude,
              lng: p.location?.longitude,
              rating: p.rating ?? null,
              reviews: p.userRatingCount ?? null,
              address: p.formattedAddress,
              photoUrl: p.photos?.[0]?.name
                ? `${url}/functions/v1/place-photo?name=${encodeURIComponent(p.photos[0].name)}&w=600`
                : undefined,
            });
          }
        }
      } catch (e) {
        console.warn('swap-stop places threw', String(e).slice(0, 200));
      }
    }

    return json({ candidates });
  } catch (e) {
    console.error('swap-stop failed', String(e).slice(0, 200));
    return json({ error: 'unavailable' }, 500);
  }
});
