// swap-stop — finds replacement POIs of the same type near a given point
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { checkRateLimit } from '../_shared/rate-limit.ts';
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  // Each call spends on Google Maps; the public key alone must not be a way
  // to run up that bill.
  const rl = await checkRateLimit(req, { name: 'swap-stop', userMax: 20, ipMax: 40, windowSec: 60 });
  if (!rl.ok && rl.response) return rl.response;

  try {
    const { lat, lng, type, excludeIds = [], transport = 'walk' } = await req.json();
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      return new Response(JSON.stringify({ error: 'lat & lng required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const includedTypes = TYPE_GROUPS[type as string] || TYPE_GROUPS.public;
    const radius = TRANSPORT_RADIUS[transport as string] ?? 1500;

    const res = await gmapsFetch(`/places/v1/places:searchNearby`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.primaryType,places.location,places.rating,places.userRatingCount,places.photos,places.formattedAddress',
      },
      body: JSON.stringify({
        includedTypes,
        maxResultCount: 12,
        rankPreference: 'POPULARITY',
        locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius } },
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      return new Response(JSON.stringify({ error: 'places error', details: data }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const candidates = (data?.places || [])
      .filter((p: any) => !excludeIds.includes(p.id))
      .slice(0, 8)
      .map((p: any) => ({
        placeId: p.id,
        name: p.displayName?.text || 'Unnamed',
        type,
        primaryType: p.primaryType || '',
        category: (p.primaryType || '').replace(/_/g, ' '),
        lat: p.location?.latitude,
        lng: p.location?.longitude,
        rating: p.rating ?? 4.3,
        reviews: p.userRatingCount ?? 0,
        address: p.formattedAddress,
        photoUrl: p.photos?.[0]?.name
          ? `${Deno.env.get('SUPABASE_URL')}/functions/v1/place-photo?name=${encodeURIComponent(p.photos[0].name)}&w=600`
          : undefined,
      }));

    return new Response(JSON.stringify({ candidates }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'unavailable' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
