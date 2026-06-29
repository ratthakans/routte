import { useEffect } from 'react';

type Importer = () => Promise<unknown>;

/**
 * Prefetches lazy route modules during browser idle time.
 * Use on hot landing pages (Home) to warm up likely next navigations.
 */
export function useIdlePrefetch(importers: Importer[]) {
  useEffect(() => {
    const run = () => {
      for (const imp of importers) {
        try { imp().catch(() => {}); } catch { /* noop */ }
      }
    };
    const w = window as any;
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(run, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(run, 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
