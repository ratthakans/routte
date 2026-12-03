'use client';
import { useEffect } from 'react';

/** Starts web-vitals sampling and the client-error report once the page is idle, so none of it is on the critical path. */
export default function Analytics() {
  useEffect(() => {
    // First-touch partner attribution on every page, not only the pass pages.
    import('@/lib/pass').then(({ captureRef }) => captureRef()).catch(() => {});
    let errors = 0; // capped per page so a render loop can't flood the table
    const onError = (e: ErrorEvent) => {
      if (errors >= 5 || !e.message) return;
      errors += 1;
      import('@/lib/analytics').then(({ track, safePath }) => track('client_error', { message: e.message.slice(0, 500), source: e.filename, path: safePath() }));
    };
    window.addEventListener('error', onError);
    const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const start = () => import('@/lib/webVitals').then(({ initWebVitals }) => initWebVitals());
    if (idle) idle(start, { timeout: 4000 }); else setTimeout(start, 2000);
    return () => window.removeEventListener('error', onError);
  }, []);
  return null;
}
