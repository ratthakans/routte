import { supabase } from '@/integrations/supabase/client';

const SESSION_KEY = 'routte-session-id';
const sessionId = (() => {
  try {
    let s = sessionStorage.getItem(SESSION_KEY);
    if (!s) {
      s = crypto.randomUUID();
      sessionStorage.setItem(SESSION_KEY, s);
    }
    return s;
  } catch {
    return crypto.randomUUID();
  }
})();

export type AnalyticsEvent =
  | 'app_open'
  | 'onboarding_started'
  | 'onboarding_completed'
  | 'onboarding_skipped'
  | 'pick_added'
  | 'pick_removed'
  | 'route_generated'
  | 'route_saved'
  | 'trip_started'
  | 'trip_completed'
  | 'wishlist_added'
  | 'premium_poi_viewed'
  | 'preferences_opened'
  | 'vibe_shown'
  | 'vibe_tapped'
  | 'stop_arrived'
  | 'stop_completed'
  | 'stop_skipped'
  | 'swap_suggested'
  | 'swap_accepted'
  | 'swap_rejected'
  | 'search_query'
  | 'filter_applied'
  | 'feedback_submitted'
  | 'cache_hit'
  | 'cache_miss'
  | 'client_error';

export const track = async (event: AnalyticsEvent, props: Record<string, unknown> = {}) => {
  try {
    const { data } = await supabase.auth.getUser();
    await supabase.from('analytics_events').insert({
      event,
      props: props as any,
      user_id: data.user?.id ?? null,
      session_id: sessionId,
    });
  } catch {
    // fail silently — telemetry never blocks UX
  }
};
