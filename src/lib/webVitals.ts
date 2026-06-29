// Reports Web Vitals (LCP, CLS, INP, FCP, TTFB) to the console + an optional
// backend sink. Lightweight, no PII, runs in production only.
import { onCLS, onINP, onLCP, onFCP, onTTFB, type Metric } from 'web-vitals';
import { supabase } from '@/integrations/supabase/client';

const SAMPLE_RATE = 0.2; // 20% of sessions

let sessionId: string | null = null;
const getSessionId = () => {
  if (sessionId) return sessionId;
  try {
    const k = '__rt_vit_sid';
    const cached = sessionStorage.getItem(k);
    if (cached) { sessionId = cached; return cached; }
    sessionId = crypto.randomUUID();
    sessionStorage.setItem(k, sessionId);
  } catch { sessionId = crypto.randomUUID(); }
  return sessionId!;
};

const send = (m: Metric) => {
  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console
    console.debug('[web-vitals]', m.name, Math.round(m.value), m.rating);
    return;
  }
  // Best-effort fire-and-forget; never block render
  supabase.functions.invoke('log-web-vital', {
    body: {
      name: m.name,
      value: m.value,
      rating: m.rating,
      id: m.id,
      session: getSessionId(),
      path: window.location.pathname,
      ua: navigator.userAgent.slice(0, 200),
    },
  }).catch(() => { /* swallow */ });
};

export function initWebVitals() {
  if (typeof window === 'undefined') return;
  if (Math.random() > SAMPLE_RATE) return;
  try {
    onCLS(send); onINP(send); onLCP(send); onFCP(send); onTTFB(send);
  } catch { /* noop */ }
}
