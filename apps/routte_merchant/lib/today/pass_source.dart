import 'dart:async';

import 'package:supabase_flutter/supabase_flutter.dart';

import 'pass_models.dart';

/// Cancels a realtime subscription.
typedef Unsubscribe = Future<void> Function();

/// Where Today's data comes from. The Supabase implementation is the real one;
/// tests and demo mode swap in fakes.
abstract class PassSource {
  Future<PassToday> fetchToday(String poiId);

  /// [onChange] fires when a redemption at this venue is inserted or updated;
  /// [onStatus] reports whether the realtime channel is connected.
  Unsubscribe subscribe(
    String poiId, {
    required void Function() onChange,
    required void Function(bool live) onStatus,
  });
}

class SupabasePassSource implements PassSource {
  SupabasePassSource(this._client);
  final SupabaseClient _client;

  @override
  Future<PassToday> fetchToday(String poiId) async {
    final data = await _client.rpc('merchant_pass_today', params: {'p_poi_id': poiId});
    return PassToday.fromJson(Map<String, dynamic>.from((data ?? const {}) as Map));
  }

  @override
  Unsubscribe subscribe(
    String poiId, {
    required void Function() onChange,
    required void Function(bool live) onStatus,
  }) {
    PostgresChangeFilter filter() => PostgresChangeFilter(
      type: PostgresChangeFilterType.eq,
      column: 'poi_id',
      value: poiId,
    );
    final channel = _client
        .channel('pass-redemptions:$poiId')
        .onPostgresChanges(
          event: PostgresChangeEvent.insert,
          schema: 'public',
          table: 'pass_redemptions',
          filter: filter(),
          callback: (_) => onChange(),
        )
        // A void (refund after redemption) changes today's list too.
        .onPostgresChanges(
          event: PostgresChangeEvent.update,
          schema: 'public',
          table: 'pass_redemptions',
          filter: filter(),
          callback: (_) => onChange(),
        )
        .subscribe((status, _) => onStatus(status == RealtimeSubscribeStatus.subscribed));
    return () async {
      await _client.removeChannel(channel);
    };
  }
}
