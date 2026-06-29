import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

/** Live count of routes started/completed today. Subscribes to trip_feedback inserts. */
export function useRoutesTodayCount() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const fetchCount = async () => {
      const { data, error } = await supabase.rpc('get_routes_today_count');
      if (alive && !error && typeof data === 'number') setCount(data);
    };
    fetchCount();
    const id = setInterval(fetchCount, 60_000);

    const channel = supabase
      .channel('routes-today')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'trip_feedback' },
        () => setCount((c) => (c ?? 0) + 1),
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'saved_routes' },
        () => setCount((c) => (c ?? 0) + 1),
      )
      .subscribe();

    return () => {
      alive = false;
      clearInterval(id);
      supabase.removeChannel(channel);
    };
  }, []);

  return count;
}
