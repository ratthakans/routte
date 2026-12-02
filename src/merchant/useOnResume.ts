import { useEffect, useRef } from 'react';

/**
 * Runs `cb` when the app comes back to the foreground (iOS resume / tab shown)
 * or the network returns. A terminal left on the counter for hours is the normal
 * case: without this it keeps showing the numbers it had when it was put down.
 * Throttled so a flurry of events refetches once.
 */
export function useOnResume(cb: () => void, minGapMs = 3000) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    let last = 0;
    const fire = () => {
      const now = Date.now();
      if (now - last < minGapMs) return;
      last = now;
      ref.current();
    };
    const onVis = () => { if (document.visibilityState === 'visible') fire(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', fire);
    window.addEventListener('focus', fire);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', fire);
      window.removeEventListener('focus', fire);
    };
  }, [minGapMs]);
}
