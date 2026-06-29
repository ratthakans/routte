import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface SocialProof {
  saves: number;
  avg_rating: number | null;
  ratings: number;
}

/** Fetch route social proof: saves count + avg rating across all users with the same route name+city. */
export function useRouteSocialProof(name: string | undefined, city: string | undefined) {
  return useQuery({
    queryKey: ['route-social-proof', name || '', city || ''],
    enabled: !!name,
    queryFn: async (): Promise<SocialProof> => {
      const { data, error } = await supabase.rpc('get_route_social_proof', {
        _name: name!,
        _city: (city || '').split(',')[0] || null,
      });
      if (error || !data) return { saves: 0, avg_rating: null, ratings: 0 };
      const row = Array.isArray(data) ? data[0] : (data as any);
      return {
        saves: Number(row?.saves || 0),
        avg_rating: row?.avg_rating != null ? Number(row.avg_rating) : null,
        ratings: Number(row?.ratings || 0),
      };
    },
    staleTime: 15 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });
}
