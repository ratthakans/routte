import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useRouteStore, type TransportMode, type Daypart } from '@/stores/useRouteStore';

/**
 * Subscribes to auth state and hydrates the local zustand store
 * from the user's `profiles` row whenever they sign in.
 */
export const useAuthSession = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const hydrate = (s: Session | null) => {
      if (!s) {
        useRouteStore.setState({ hasCompletedOnboarding: false });
        return;
      }
      // Defer DB fetch to avoid blocking the auth callback
      setTimeout(async () => {
        const { data } = await supabase
          .from('profiles')
          .select('has_completed_onboarding, interests, mood, transport, daypart, pace, time_of_day, social_mode, food_role, discovery')
          .eq('user_id', s.user.id)
          .maybeSingle();
        if (!data) return;
        useRouteStore.setState({
          hasCompletedOnboarding: !!data.has_completed_onboarding,
          interests: data.interests ?? [],
          mood: data.mood ?? null,
          transport: ((data.transport as TransportMode) || 'walk'),
          daypart: ((data.daypart as Daypart) || 'morning'),
          pace: ((data as any).pace ?? null),
          timeOfDay: ((data as any).time_of_day ?? null),
          socialMode: ((data as any).social_mode ?? null),
          foodRole: ((data as any).food_role ?? null),
          discovery: ((data as any).discovery ?? null),
        });
      }, 0);
    };

    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      hydrate(s);
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      hydrate(data.session);
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return { session, loading };
};

/** Persist current store prefs to the user's profile row. */
export const syncProfileFromStore = async (userId: string) => {
  const s = useRouteStore.getState();
  // Upsert (not update) — a user whose profiles row predates the signup trigger
  // (or was never created) has no row, and .update().eq() would silently write
  // 0 rows, losing onboarding completion + prefs server-side.
  await supabase
    .from('profiles')
    .upsert({
      user_id: userId,
      has_completed_onboarding: s.hasCompletedOnboarding,
      interests: s.interests,
      mood: s.mood,
      transport: s.transport,
      daypart: s.daypart,
      pace: s.pace,
      time_of_day: s.timeOfDay,
      social_mode: s.socialMode,
      food_role: s.foodRole,
      discovery: s.discovery,
    } as any, { onConflict: 'user_id' });
};
