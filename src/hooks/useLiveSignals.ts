import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { LiveKind } from '@/data/mockData';

export type LiveByPoi = Map<string, Array<{ kind: LiveKind; note: string | null }>>;

/**
 * What venues in a city are saying right now, keyed by POI id, kept current
 * over realtime. Empty (never an error) until the live-signals table exists.
 */
export function useLiveSignals(city: string): LiveByPoi {
  const [map, setMap] = useState<LiveByPoi>(new Map());

  useEffect(() => {
    const key = city.split(',')[0].trim();
    if (!key) return;
    let alive = true;
    const load = async () => {
      const { data, error } = await (supabase as any)
        .from('poi_live_updates')
        .select('poi_id,kind,note')
        .eq('city', key)
        .gt('expires_at', new Date().toISOString());
      if (!alive || error) return;
      const next: LiveByPoi = new Map();
      for (const r of (data || []) as any[]) {
        const arr = next.get(r.poi_id) || [];
        arr.push({ kind: r.kind, note: r.note });
        next.set(r.poi_id, arr);
      }
      setMap(next);
    };
    load();
    // Any change anywhere reloads this city's list — signals are few, and a
    // server-side filter on a city name with a space in it is not worth the risk.
    const ch = supabase
      .channel(`live-signals:${key}`)
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'poi_live_updates' }, () => { void load(); })
      .subscribe();
    // Signals expire without a database event; re-read so they drop off on time.
    const tick = setInterval(load, 5 * 60_000);
    return () => { alive = false; supabase.removeChannel(ch); clearInterval(tick); };
  }, [city]);

  return map;
}
