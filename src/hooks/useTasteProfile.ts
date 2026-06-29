import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useRouteStore } from '@/stores/useRouteStore';

export interface TasteProfile {
  user_id: string;
  top_interests: string[];
  top_categories: string[];
  top_moods: string[];
  top_cities: string[];
  avg_transport: string | null;
  avg_daypart: string | null;
  total_routes: number;
  verified_poi_ratio: number;
  persona: string | null;
  updated_at: string;
}

export function useTasteProfile() {
  const userId = useRouteStore((s) => s.userId);
  return useQuery({
    queryKey: ['taste-profile', userId || 'anon'],
    enabled: !!userId,
    queryFn: async (): Promise<TasteProfile | null> => {
      if (!userId) return null;
      const { data } = await supabase
        .from('user_taste_profile')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
      return (data as TasteProfile | null) || null;
    },
    staleTime: 24 * 60 * 60 * 1000,
    gcTime: 48 * 60 * 60 * 1000,
  });
}

/** Trigger a server-side recompute (debounced via localStorage). Safe to call anywhere. */
export function refreshTasteProfile(userId: string, force = false) {
  const key = `taste-refresh:${userId}`;
  const last = Number(localStorage.getItem(key) || 0);
  const TWENTY_FOUR_H = 24 * 60 * 60 * 1000;
  if (!force && Date.now() - last < TWENTY_FOUR_H) return Promise.resolve(null);
  localStorage.setItem(key, String(Date.now()));
  return supabase.functions.invoke('refresh-taste-profile', { body: { userId } }).catch(() => null);
}

/** Mount once at app root: auto-refresh on session load. */
export function useTasteProfileAutoRefresh() {
  const userId = useRouteStore((s) => s.userId);
  const ran = useRef(false);
  useEffect(() => {
    if (!userId || ran.current) return;
    ran.current = true;
    refreshTasteProfile(userId);
  }, [userId]);
}
