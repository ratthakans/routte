import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Where one event goes. See [Analytics.plan].
enum AnalyticsSink { drop, passRpc, table }

/// Funnel events, stored in `analytics_events` like the web's
/// (src/lib/analytics.ts). A failed write is swallowed and never reaches the
/// traveller.
///
/// The Route Pass funnel ([passEvents]) goes through `track_pass_event`, which
/// guests may call too: with the wallet token for everything that happens on a
/// pass, without one only for `pass_buy_click`. The server adds the order id.
/// Every other event is a direct insert, which the table accepts from
/// signed-in users only.
///
/// Debug builds send nothing unless built with `--dart-define=DEV_ANALYTICS=true`,
/// so Simulator runs leave the production funnel alone.
class Analytics {
  Analytics._();
  static const passEvents = {
    'pass_buy_click',
    'pass_redeem_started',
    'pass_redeemed',
    'pass_wallet_opened',
    'pass_redeem_failed',
  };
  static const _debugSend = bool.fromEnvironment('DEV_ANALYTICS');
  static final String _session = _newSession();
  static String _newSession() {
    final r = math.Random.secure();
    return 'app-${List.generate(12, (_) => r.nextInt(36).toRadixString(36)).join()}';
  }

  @visibleForTesting
  static AnalyticsSink plan(
    String event, {
    String? walletToken,
    required bool signedIn,
  }) {
    // The debug sample pass never reaches the server.
    if (walletToken == 'mock-token') return AnalyticsSink.drop;
    if (passEvents.contains(event)) {
      final hasToken = walletToken != null && walletToken.isNotEmpty;
      return hasToken || event == 'pass_buy_click'
          ? AnalyticsSink.passRpc
          : AnalyticsSink.drop;
    }
    return signedIn ? AnalyticsSink.table : AnalyticsSink.drop;
  }

  static void track(
    String event, [
    Map<String, Object?> props = const {},
    String? walletToken,
  ]) {
    if (kDebugMode && !_debugSend) return;
    try {
      final c = Supabase.instance.client;
      final uid = c.auth.currentUser?.id;
      final all = {...props, 'platform': 'app'};
      switch (plan(event, walletToken: walletToken, signedIn: uid != null)) {
        case AnalyticsSink.drop:
          return;
        case AnalyticsSink.passRpc:
          c
              .rpc(
                'track_pass_event',
                params: {
                  'p_name': event,
                  'p_props': {...all, 'session_id': _session},
                  'p_wallet_token': walletToken,
                },
              )
              .then((_) {}, onError: (_) {});
        case AnalyticsSink.table:
          c
              .from('analytics_events')
              .insert({
                'event': event,
                'props': all,
                'user_id': uid,
                'session_id': _session,
              })
              .then((_) {}, onError: (_) {});
      }
    } catch (_) {
      /* analytics never breaks the app */
    }
  }
}
