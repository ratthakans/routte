// Web Vitals (LCP, CLS, INP, FCP, TTFB) for a sample of visits, to the same log-web-vital function the app uses.
import { onCLS, onINP, onLCP, onFCP, onTTFB, type Metric } from 'web-vitals';
import { safePath } from './analytics';

const SAMPLE_RATE = 0.2; // 20% of sessions

const send = async (m: Metric) => {
  try {
    const { supabase } = await import('@/integrations/supabase/client');
    await supabase.functions.invoke('log-web-vital', {
      body: { name: m.name, value: m.value, rating: m.rating, id: m.id, session: sessionStorage.getItem('routte-session-id') ?? m.id, path: safePath(), ua: navigator.userAgent.slice(0, 200) },
    });
  } catch { /* swallow */ }
};

export function initWebVitals() {
  if (Math.random() > SAMPLE_RATE) return;
  try { onCLS(send); onINP(send); onLCP(send); onFCP(send); onTTFB(send); } catch { /* noop */ }
}
