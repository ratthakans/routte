/**
 * Hydrates the in-memory store from Supabase on auth, and re-hydrates on auth
 * state changes. Mutations push to DB inside the store itself (see useRouteStore).
 */
import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useRouteStore } from '@/stores/useRouteStore';
import { dbLoadSavedRoutes, dbLoadPoiBucket } from '@/lib/dbSync';

export const useDbSync = () => {
  useEffect(() => {
    const hydrate = async (userId: string | null) => {
      useRouteStore.getState().setUserId(userId);
      if (!userId) return;
      const [saved, wishlist, picks] = await Promise.all([
        dbLoadSavedRoutes(userId),
        dbLoadPoiBucket(userId, 'wishlist'),
        dbLoadPoiBucket(userId, 'picks'),
      ]);
      useRouteStore.getState().hydrateFromDb({ savedRoutes: saved, wishlist, picks });
    };

    supabase.auth.getSession().then(({ data }) => {
      hydrate(data.session?.user.id || null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      // defer to avoid deadlock
      setTimeout(() => hydrate(session?.user.id || null), 0);
    });

    return () => sub.subscription.unsubscribe();
  }, []);
};
