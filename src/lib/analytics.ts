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

// First-touch UTM attribution: captured once from the landing URL, persisted,
// and attached to every event so campaigns can be tied to activation.
const UTM_KEY = 'routte-utm';
const utm: Record<string, string> = (() => {
  try {
    const stored = localStorage.getItem(UTM_KEY);
    if (stored) return JSON.parse(stored);
    const params = new URLSearchParams(window.location.search);
    const found: Record<string, string> = {};
    for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      const v = params.get(k);
      if (v) found[k] = v.slice(0, 100);
    }
    if (Object.keys(found).length > 0) localStorage.setItem(UTM_KEY, JSON.stringify(found));
    return found;
  } catch {
    return {};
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
  | 'client_error'
  | 'signup_completed'
  | 'share_completed'
  | 'demo_signup_click'
  | 'passport_opened'
  | 'passport_qr_shown'
  | 'passport_upgrade_interest'
  | 'passport_shared'
  | 'launch_page_viewed'
  | 'launch_registered'
  | 'launch_invite_shared'
  | 'passport_qr_opened'
  | 'perk_rail_tapped'
  | 'upgrade_confirmed'
  | 'redemption_confirmed_realtime'
  | 'trip_pass_interest'
  | 'walk_mode_opened'
  | 'walk_mode_generated'
  | 'live_update_posted'
  | 'story_submitted'
  | 'early_access_signup'
  | 'home_chip_selected'
  | 'referral_shared'
  | 'shared_route_opened'
  | 'shared_route_cta'
  | 'redemption_shared'
  | 'pos_charge_response'
  | 'perks_map_opened'
  | 'perks_map_pin_tapped';

export const track = async (event: AnalyticsEvent, props: Record<string, unknown> = {}) => {
  try {
    const { data } = await supabase.auth.getUser();
    await supabase.from('analytics_events').insert({
      event,
      props: { ...utm, ...props } as any,
      user_id: data.user?.id ?? null,
      session_id: sessionId,
    });
  } catch {
    // fail silently — telemetry never blocks UX
  }
};

/**
 * Report a caught error to the analytics sink instead of swallowing it.
 * Use in money/data paths where a silent failure would otherwise render "฿0"
 * or an empty screen indistinguishable from a genuine empty state.
 */
export const reportError = (context: string, error: unknown, extra: Record<string, unknown> = {}) => {
  const message = error instanceof Error ? error.message : String(error);
  if (import.meta.env.DEV) console.warn(`[${context}]`, message);
  void track('client_error', { context, message, ...extra });
};
