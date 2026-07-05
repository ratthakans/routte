// ROUTTE — Journey: cities based + stamps per city (the portable nomad story).
import { supabase } from '@/integrations/supabase/client';
import { estimateSaved } from '@/lib/passport';

const from = (table: string) => (supabase.from as any)(table);

export interface JourneyCity {
  city: string;
  started_at: string;
  ended_at: string | null;
  days: number;
  stamps: number;
  current: boolean;
}

export interface Journey {
  cities: JourneyCity[];
  totalCities: number;
  totalStamps: number;
  totalSaved: number;
}

const daysBetween = (a: string, b: string | null) => {
  const end = b ? new Date(b).getTime() : Date.now();
  return Math.max(1, Math.round((end - new Date(a).getTime()) / 86400000));
};

export async function getJourney(userId: string): Promise<Journey> {
  const [{ data: stints }, { data: reds }] = await Promise.all([
    from('base_stints').select('city,started_at,ended_at').eq('user_id', userId).order('started_at', { ascending: false }),
    from('redemptions').select('value_desc,amount,status,pois(city)').eq('user_id', userId).in('status', ['confirmed', 'verified']),
  ]);

  // stamps + savings grouped by city
  const byCity: Record<string, number> = {};
  let totalSaved = 0;
  ((reds || []) as any[]).forEach((r) => {
    const c = r.pois?.city || 'Somewhere';
    byCity[c] = (byCity[c] || 0) + 1;
    if (r.status === 'confirmed') totalSaved += estimateSaved(r.value_desc, r.amount);
  });

  const cities: JourneyCity[] = ((stints || []) as any[]).map((s) => ({
    city: s.city,
    started_at: s.started_at,
    ended_at: s.ended_at,
    days: daysBetween(s.started_at, s.ended_at),
    stamps: byCity[s.city] || 0,
    current: s.ended_at == null,
  }));

  const totalStamps = Object.values(byCity).reduce((a, b) => a + b, 0);
  return {
    cities,
    totalCities: new Set(cities.map((c) => c.city)).size,
    totalStamps,
    totalSaved,
  };
}
