import { useEffect, useState } from 'react';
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
  const [error, setError] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login', { replace: true }); return; }
      setUserId(user.id);
      try {
        const vs = await getMyVenues(user.id);
        if (!vs.length) { navigate('/register', { replace: true }); return; }
        setVenues(vs);
        let saved: string | null = null;
        try { saved = localStorage.getItem(KEY); } catch { /* private mode */ }
        setVenueState(vs.find((v) => v.id === saved) || vs[0]);
      } catch {
        setError(true);
      }
    })();
  }, [navigate]);

  const setVenue = (v: Venue) => {
    setVenueState(v);
    try { localStorage.setItem(KEY, v.id); } catch { /* private mode */ }
  };

  return { venues, venue, setVenue, userId, error };
}
