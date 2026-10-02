import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useRouteStore } from '@/stores/useRouteStore';

const FLAG = 'routte-autoloc-asked';

/**
 * On Home mount: try to silently detect city via GPS + reverse-geocode and
 * update `lastLocation`. Only prompts the user once per session, and only
 * when permission is already granted or unset. Fails silently — never
 * blocks UI.
 *
 * Never over a city the member picked themselves: GPS used to replace a
 * CityPicker choice every time Home mounted, so planning tomorrow in Lampang
 * from a sofa in Chiang Mai was impossible. "Use my location" hands control
 * back to GPS.
 */
export const useAutoLocation = () => {
  const setLastLocation = useRouteStore((s) => s.setLastLocation);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    // Demo mode picked a city on purpose; GPS must not quietly switch it back
    // to the real one mid-presentation.
    if (/^demo\s/i.test(useRouteStore.getState().lastLocation)) return;
    const pickedByHand = () => useRouteStore.getState().locationSource === 'manual';
    if (pickedByHand()) return;
    let cancelled = false;

    const detect = () => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          if (cancelled || pickedByHand()) return;
          try {
            const { data, error } = await supabase.functions.invoke('reverse-geocode', {
              body: { lat: pos.coords.latitude, lng: pos.coords.longitude },
            });
            // Skip 'Unknown' / empty labels so we never overwrite a good city
            const label: string | undefined = data?.label;
            // Re-checked on arrival: the geocode can take seconds, and a city
            // picked while it was out must win over the slower answer.
            if (!cancelled && !error && label && label.toLowerCase() !== 'unknown' && !pickedByHand()) {
              setLastLocation(label, 'gps');
            }
          } catch { /* silent */ }
        },
        () => { /* permission denied / timeout — silent */ },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
      );
    };

    const run = async () => {
      try {
        if ('permissions' in navigator) {
          const status = await (navigator as any).permissions.query({ name: 'geolocation' });
          if (status.state === 'granted') return detect();
          if (status.state === 'denied') return;
        }
        // 'prompt' or no Permissions API → ask once per session
        if (sessionStorage.getItem(FLAG)) return;
        sessionStorage.setItem(FLAG, '1');
        detect();
      } catch { /* silent */ }
    };

    run();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
};
