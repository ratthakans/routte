// ROUTTE — Travel map: cities you've traveled (from completed trips + stamps).
// Mass-friendly: driven by trips, not nomad "base stints".
import { supabase } from '@/integrations/supabase/client';
import { estimateSaved } from '@/lib/passport';

const from = supabase.from.bind(supabase) as typeof supabase.from;

export interface JourneyCity {
  city: string;
  trips: number;
  stamps: number;
  first: string;
  last: string;
}

export interface Journey {
  cities: JourneyCity[];
  totalCities: number;
  totalTrips: number;
  totalStamps: number;
  totalSaved: number;
}

export async function getJourney(userId: string): Promise<Journey> {
  const [{ data: routes }, { data: reds }] = await Promise.all([
    from('saved_routes').select('city,completed_at').eq('user_id', userId).not('completed_at', 'is', null),
    from('redemptions').select('value_desc,amount,status,created_at,pois(city)').eq('user_id', userId).in('status', ['confirmed', 'verified']),
  ]);

  const map: Record<string, JourneyCity> = {};
  // Normalize city keys: redemptions carry "Chiang Mai" (pois.city) while saved
  // routes carry the full "Chiang Mai, Thailand" location string — raw keys made
  // the same city render as two passport stamps and inflated the city count.
  const touch = (city: string, at: string) => {
    const c = (city || 'Somewhere').split(',')[0].trim() || 'Somewhere';
    if (!map[c]) map[c] = { city: c, trips: 0, stamps: 0, first: at, last: at };
    if (at < map[c].first) map[c].first = at;
    if (at > map[c].last) map[c].last = at;
    return map[c];
  };

  ((routes || []) as any[]).forEach((r) => { touch(r.city, r.completed_at).trips += 1; });
  let totalSaved = 0;
  ((reds || []) as any[]).forEach((r) => {
    const m = touch(r.pois?.city, r.created_at);
    m.stamps += 1;
    if (r.status === 'confirmed') totalSaved += estimateSaved(r.value_desc, r.amount);
  });

  const cities = Object.values(map).sort((a, b) => b.last.localeCompare(a.last));
  return {
    cities,
    totalCities: cities.length,
    totalTrips: cities.reduce((s, c) => s + c.trips, 0),
    totalStamps: cities.reduce((s, c) => s + c.stamps, 0),
    totalSaved,
  };
}
