import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface Vibe {
  id: string;
  title: string;
  subtitle: string;
  narrative: string;
  daypart: 'morning' | 'afternoon' | 'evening' | 'night';
  interests: string[];
  mood: string;
  iconKey: 'coffee' | 'utensils' | 'camera' | 'moon' | 'sun' | 'cloud' | 'sparkles' | 'mountain';
}

export interface UseVibesInput {
  city: string;
  daypart: string;
  interests: string[];
  mood: string | null;
  tasteProfile: any | null;
}

export function useSuggestVibes(input: UseVibesInput) {
  return useQuery({
    queryKey: ['suggest-vibes', input.city, input.daypart, input.interests.join(','), input.mood || '', input.tasteProfile ? 'p' : 'np'],
    queryFn: async (): Promise<{ vibes: Vibe[]; fallback: boolean }> => {
      const { data, error } = await supabase.functions.invoke('suggest-vibes', { body: input });
      if (error || !data?.vibes) {
        // Don't swallow this silently — an empty result makes the whole
        // "AI picks" rail vanish from Home, which reads as a missing feature
        // rather than a failed fetch.
        console.error('suggest-vibes failed', error?.message || 'no vibes in response');
        return { vibes: [], fallback: true };
      }
      return data;
    },
    staleTime: 30 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });
}
