import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { getMyVenues, type Venue } from '@/lib/merchant';

const KEY = 'routte-merchant-venue';

/**
 * The signed-in venue, shared by every tab. A group with several branches
 * picks one and every tab follows it, instead of each screen defaulting back
 * to the first branch.
 */
export function useMyVenue() {
  const navigate = useNavigate();
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venue, setVenueState] = useState<Venue | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login', { replace: true }); return; }
      setUserId(user.id);
      setEmail(user.email ?? '');
      try {
        // Only a SUCCESSFUL empty result means "no venues" — a network failure
        // must not bounce an existing merchant to /register.
        const vs = await getMyVenues(user.id);
        if (!vs.length) { navigate('/register', { replace: true }); return; }
        setVenues(vs);
        let saved: string | null = null;
        try { saved = localStorage.getItem(KEY); } catch { /* private mode */ }
        setVenueState(vs.find((v) => v.id === saved) || vs[0]);
      } catch {
        setError(true);
      }
      setLoading(false);
    })();
  }, [navigate, tick]);

  const setVenue = useCallback((v: Venue) => {
    setVenueState(v);
    try { localStorage.setItem(KEY, v.id); } catch { /* private mode */ }
  }, []);

  /** Re-run the load after a failure (the error screen's Retry). */
  const retry = useCallback(() => { setError(false); setLoading(true); setTick((n) => n + 1); }, []);

  return { venues, venue, setVenue, userId, email, error, loading, retry };
}
