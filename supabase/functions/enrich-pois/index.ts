// AI Enrich POIs — Google Places (real data) + Gemini 3 Flash (description/mood/tags)
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { gmapsFetch } from '../_shared/google-maps.ts';
import { aiJson } from '../_shared/anthropic.ts';

interface InputRow {
  name: string;
  city: string;
  typeHint?: string;
}

interface PlacesResult {
  placeId?: string;
  lat?: number;
  lng?: number;
  address?: string;
  rating?: number;
  reviews?: number;
  primaryType?: string;
  openingHours?: string;
  photoUrl?: string;
  website?: string;
  phone?: string;
  priceLevel?: string;
  googleMapsUrl?: string;
}

const PUBLIC_PRIMARY = new Set([
  'tourist_attraction', 'park', 'museum', 'art_gallery', 'hindu_temple',
  'buddhist_temple', 'church', 'mosque', 'place_of_worship', 'monument',
  'historical_landmark', 'cultural_landmark', 'landmark',
]);

const COMMERCIAL_PRIMARY = new Set([
  'restaurant', 'cafe', 'coffee_shop', 'bar', 'shopping_mall', 'market',
  'night_club', 'department_store', 'food', 'meal_takeaway', 'bakery',
  'ice_cream_shop', 'spa',
]);

const PRICE_MAP: Record<string, string> = {
  PRICE_LEVEL_FREE: 'Free',
  PRICE_LEVEL_INEXPENSIVE: '$',
  PRICE_LEVEL_MODERATE: '$$',
  PRICE_LEVEL_EXPENSIVE: '$$$',
  PRICE_LEVEL_VERY_EXPENSIVE: '$$$$',
};

async function placesSearch(name: string, city: string): Promise<PlacesResult> {
  try {
    const res = await gmapsFetch(`/places/v1/places:searchText`, {
      method: 'POST',
      headers: {
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.primaryType,places.regularOpeningHours,places.photos,places.websiteUri,places.internationalPhoneNumber,places.priceLevel,places.googleMapsUri',
      },
      body: JSON.stringify({ textQuery: `${name} ${city}`, maxResultCount: 1, languageCode: 'th' }),
    });
    const data = await res.json();
    const p = data?.places?.[0];
    if (!p) return {};
    const hours = p.regularOpeningHours?.weekdayDescriptions?.slice(0, 2).join(' / ') || undefined;
    return {
      placeId: p.id,
      lat: p.location?.latitude,
      lng: p.location?.longitude,
      address: p.formattedAddress,
      rating: p.rating,
      reviews: p.userRatingCount,
      primaryType: p.primaryType,
      openingHours: hours,
      photoUrl: p.photos?.[0]?.name
        ? `${Deno.env.get('SUPABASE_URL')}/functions/v1/place-photo?name=${encodeURIComponent(p.photos[0].name)}&w=800`
        : undefined,
      website: p.websiteUri,
      phone: p.internationalPhoneNumber,
      priceLevel: p.priceLevel ? PRICE_MAP[p.priceLevel] : undefined,
      googleMapsUrl: p.googleMapsUri,
    };
  } catch (e) {
    console.warn('placesSearch failed for', name, (e as Error).message);
    return {};
  }
}

function inferType(primaryType: string | undefined, hint: string): 'public' | 'commercial' {
  if (primaryType) {
    if (COMMERCIAL_PRIMARY.has(primaryType)) return 'commercial';
    if (PUBLIC_PRIMARY.has(primaryType)) return 'public';
  }
  const t = hint.toLowerCase();
  if (/(shopping|mall|market|restaurant|cafe|coffee|bar|nightlife|food|ตลาด|ห้าง|ร้าน)/.test(t)) return 'commercial';
  return 'public';
}

async function aiEnrichBatch(items: Array<{ name: string; city: string; type: string; primaryType?: string }>) {
  const sys = `You enrich POIs for a Thai travel app. For each item, return JSON with: description (1-2 ประโยคภาษาไทย กระชับ), mood (1 English word like Serene/Vibrant/Sacred/Trendy), highlights (array of 3-4 short Thai phrases), tags (array of 3-5 lowercase english tags), best_time (array from morning|afternoon|evening|sunset|night), suggested_for (array from culture|foodie|photographer|family|couple|solo|nightlife), crowd_level (Quiet|Moderate|Busy), dwell_minutes (15-90 int), explore_category (places|food|nightlife|shopping|wellness). Output strict JSON object {results: [...]} matching input order.`;
  const user = `Items:\n${JSON.stringify(items, null, 0)}\n\nReturn JSON {"results":[{description, mood, highlights, tags, best_time, suggested_for, crowd_level, dwell_minutes, explore_category}, ...]}`;
  const parsed = await aiJson({ system: sys, user, maxTokens: 8000 });
  return Array.isArray(parsed?.results) ? parsed.results : [];
}

// Concurrency-limited map
async function pMap<T, R>(items: T[], fn: (t: T, i: number) => Promise<R>, concurrency = 5): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const i = idx++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const body = await req.json();
    const rows: InputRow[] = Array.isArray(body?.rows) ? body.rows : [];
    if (rows.length === 0) {
      return new Response(JSON.stringify({ error: 'rows required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (rows.length > 15) {
      return new Response(JSON.stringify({ error: 'max 15 rows per call' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Step 1: Google Places (parallel, concurrency 5)
    const places = await pMap(rows, (r) => placesSearch(r.name, r.city), 5);

    // Step 2: AI enrich (single batch call)
    const aiItems = rows.map((r, i) => ({
      name: r.name,
      city: r.city,
      type: inferType(places[i].primaryType, r.typeHint || ''),
      primaryType: places[i].primaryType,
    }));
    let aiResults: any[] = [];
    try {
      aiResults = await aiEnrichBatch(aiItems);
    } catch (e) {
      console.error('AI enrich failed:', (e as Error).message);
    }
    // Positional merge below assumes 1:1 alignment. If the model returned a
    // different count, the alignment is unreliable — drop AI enrichment rather
    // than attach the wrong data to a POI.
    if (aiResults.length !== aiItems.length) {
      console.warn(`AI enrich count mismatch (${aiResults.length} vs ${aiItems.length}) — skipping AI fields`);
      aiResults = [];
    }

    // Step 3: Merge
    const enriched = rows.map((r, i) => {
      const p = places[i];
      const ai = aiResults[i] || {};
      const type = inferType(p.primaryType, r.typeHint || '');
      return {
        name: r.name,
        city: r.city,
        type,
        lat: p.lat ?? null,
        lng: p.lng ?? null,
        address: p.address ?? null,
        rating: p.rating ?? null,
        reviews: p.reviews ?? null,
        photo_url: p.photoUrl ?? null,
        website: p.website ?? null,
        phone: p.phone ?? null,
        google_maps_url: p.googleMapsUrl ?? null,
        place_id: p.placeId ?? null,
        price_range: p.priceLevel ?? null,
        opening_hours: p.openingHours ?? null,
        category: r.typeHint || p.primaryType?.replace(/_/g, ' ') || (type === 'commercial' ? 'commercial' : 'attraction'),
        description: ai.description ?? null,
        mood: ai.mood ?? null,
        highlights: Array.isArray(ai.highlights) ? ai.highlights.slice(0, 4) : [],
        tags: Array.isArray(ai.tags) ? ai.tags.slice(0, 5).map((t: any) => String(t).toLowerCase()) : [],
        best_time: Array.isArray(ai.best_time) ? ai.best_time : [],
        suggested_for: Array.isArray(ai.suggested_for) ? ai.suggested_for : [],
        crowd_level: ai.crowd_level ?? null,
        dwell_minutes: typeof ai.dwell_minutes === 'number' ? Math.max(15, Math.min(90, ai.dwell_minutes)) : 50,
        explore_category: ai.explore_category ?? 'places',
        geocodeFailed: p.lat == null || p.lng == null,
      };
    });

    return new Response(JSON.stringify({ results: enriched }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : 'unknown' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
