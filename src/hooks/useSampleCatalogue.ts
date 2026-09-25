import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useRouteStore } from '@/stores/useRouteStore';
import { isLiveCity, isSampleLocation, realLocation, SAMPLE_LOCATION } from '@/lib/cities';

// Two answers, read once per launch:
//  open   — app_flags.preview_catalogue: the sample catalogue is on for
//           everyone, so Chiang Mai opens on it by default.
//  canSee — can_see_demo(): this caller may read it at all (open, or an
//           admin/demo account using Demo mode while it is closed).
let cached: { open: boolean; canSee: boolean } | null = null;
let inflight: Promise<{ open: boolean; canSee: boolean }> | null = null;
const KEY = 'routte-sample-flags';

export function sampleCatalogueState(): Promise<{ open: boolean; canSee: boolean }> {
  if (cached) return Promise.resolve(cached);
  inflight ??= (async () => {
    try {
      const [flag, see] = await Promise.all([
        (supabase.from as any)('app_flags').select('enabled').eq('key', 'preview_catalogue').maybeSingle(),
        (supabase.rpc as any)('can_see_demo'),
      ]);
      if (flag.error || see.error) throw flag.error || see.error;
      cached = { open: !!flag.data?.enabled, canSee: !!see.data };
      try { localStorage.setItem(KEY, JSON.stringify(cached)); } catch { /* private mode */ }
    } catch {
      // Offline: the last answer this device saw, else closed.
      try { cached = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { cached = null; }
      cached ??= { open: false, canSee: false };
      inflight = null;
    }
    return cached!;
  })();
  return inflight;
}

/** Forget the cached answer (after sign-in/out, when the caller changes). */
export function resetSampleCatalogueState() { cached = null; inflight = null; }

/**
 * Keeps the member in the right catalogue for their city:
 * - in Chiang Mai, the sample catalogue while it is open, unless they chose
 *   real places only;
 * - back to the real city if they opt out, or may no longer see it.
 * Picking a city or a GPS fix lands on "Chiang Mai"; this maps it across.
 */
export function useSampleCatalogue(userId?: string | null) {
  const lastLocation = useRouteStore((s) => s.lastLocation);
  const optOut = useRouteStore((s) => s.previewOptOut);
  // A different caller may see a different catalogue — ask again.
  useEffect(() => { resetSampleCatalogueState(); }, [userId]);
  useEffect(() => {
    let cancelled = false;
    void sampleCatalogueState().then(({ open, canSee }) => {
      if (cancelled) return;
      const st = useRouteStore.getState();
      const loc = st.lastLocation;
      if (isSampleLocation(loc)) {
        if (!canSee || optOut) st.setLastLocation(realLocation(loc) || 'Chiang Mai, Thailand');
        return;
      }
      if (open && !optOut && isLiveCity(loc)) st.setLastLocation(SAMPLE_LOCATION);
    });
    return () => { cancelled = true; };
  }, [lastLocation, optOut, userId]);
}
