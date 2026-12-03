import 'dart:math' as math;

import 'package:supabase_flutter/supabase_flutter.dart';

/// Funnel events, written to the same `analytics_events` table as the web
/// (src/lib/analytics.ts): `{event, props, user_id, session_id}`. The table
/// accepts inserts from signed-in users only, so a guest's events are dropped;
/// like the web, a failed write is swallowed and never reaches the traveller.
///
/// Names follow src/lib/pass.ts: pass_sales_viewed, pass_buy_click,
/// pass_redeem_started, pass_redeemed, pass_recap_shared, pass_recap_saved.
/// The app adds two the web does not have yet: pass_wallet_opened and
/// pass_redeem_failed.
class Analytics {
  Analytics._();
  static final String _session = _newSession();
  static String _newSession() {
    final r = math.Random.secure();
    return 'app-${List.generate(12, (_) => r.nextInt(36).toRadixString(36)).join()}';
  }

  static void track(String event, [Map<String, Object?> props = const {}]) {
    try {
      final c = Supabase.instance.client;
      final uid = c.auth.currentUser?.id;
      if (uid == null) return;
      c
          .from('analytics_events')
          .insert({
            'event': event,
            'props': {...props, 'platform': 'app'},
            'user_id': uid,
            'session_id': _session,
          })
          .then((_) {}, onError: (_) {});
    } catch (_) {
      /* analytics never breaks the app */
    }
  }
}
