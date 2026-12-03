// Funnel events for the public site, written the way the app does (src/lib/analytics.ts): a row in
// analytics_events with a per-tab session id and first-touch UTMs. Fire-and-forget: telemetry never blocks UX.
// The Supabase client is loaded on first use, not on page load.

const SESSION_KEY = 'routte-session-id';
const UTM_KEY = 'routte-utm';

const sessionId = (): string => {
  try {
    let s = sessionStorage.getItem(SESSION_KEY);
    if (!s) { s = crypto.randomUUID(); sessionStorage.setItem(SESSION_KEY, s); }
    return s;
  } catch { return crypto.randomUUID(); }
};

/** First-touch campaign attribution from the landing URL, kept for the visit. */
const utm = (): Record<string, string> => {
  try {
    const stored = localStorage.getItem(UTM_KEY);
    if (stored) return JSON.parse(stored);
    const params = new URLSearchParams(window.location.search);
    const found: Record<string, string> = {};
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      const v = params.get(k);
      if (v) found[k] = v.slice(0, 100);
    }
    if (Object.keys(found).length) localStorage.setItem(UTM_KEY, JSON.stringify(found));
    return found;
  } catch { return {}; }
};

/** The path to report: never the wallet token (it is the credential for someone's pass). */
export const safePath = (pathname = typeof window !== 'undefined' ? window.location.pathname : '') =>
  pathname.replace(/(\/pass\/w\/)[^/?#]+/, '$1:token');

/** What every event carries: first-touch UTMs, the safe path and the per-tab session id. */
export const eventContext = (): Record<string, string> => ({ ...utm(), path: safePath(), session_id: sessionId() });

export const track = async (event: string, props: Record<string, unknown> = {}) => {
  try {
    const { supabase } = await import('@/integrations/supabase/client');
    await supabase.from('analytics_events').insert({
      event,
      props: { ...utm(), path: safePath(), ...props } as never,
      user_id: null,
      session_id: sessionId(),
    });
  } catch { /* fail silently */ }
};

export const reportError = (context: string, error: unknown, extra: Record<string, unknown> = {}) => {
  const message = error instanceof Error ? error.message : String(error);
  void track('client_error', { context, message: message.slice(0, 500), ...extra });
};
