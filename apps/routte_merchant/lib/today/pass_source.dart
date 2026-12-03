import 'dart:async';

import 'package:supabase_flutter/supabase_flutter.dart';

import 'pass_models.dart';

/// Why `merchant_pass_redeem` refused (its exception message is the code).
enum RedeemError { notStaff, tooMany, badRef, notFound, ambiguous, wrongVenue, alreadyRedeemed, network, unknown }

class RedeemException implements Exception {
  const RedeemException(this.error);
  final RedeemError error;
  @override
  String toString() => 'RedeemException(${error.name})';
}

RedeemError redeemErrorFrom(String? message, String? code) {
  switch (message) {
    case 'not_staff':
      return RedeemError.notStaff;
    case 'too_many':
      return RedeemError.tooMany;
    case 'bad_ref':
      return RedeemError.badRef;
    case 'pass_not_found':
      return RedeemError.notFound;
    case 'ambiguous':
      return RedeemError.ambiguous;
    case 'wrong_venue':
      return RedeemError.wrongVenue;
    case 'already_redeemed':
      return RedeemError.alreadyRedeemed;
  }
  return code == '42501' ? RedeemError.notStaff : RedeemError.unknown;
}

/// Cancels a realtime subscription.
typedef Unsubscribe = Future<void> Function();

/// Where Today's data comes from. The Supabase implementation is the real one;
/// tests and demo mode swap in fakes.
abstract class PassSource {
  Future<PassToday> fetchToday(String poiId);

  /// Fallback for a guest whose phone fails: redeem THIS venue's stop on the
  /// pass with [ref]. Throws [RedeemException]. Safe to retry: a second attempt
  /// answers [RedeemError.alreadyRedeemed].
  Future<PassRedemption> redeem(String poiId, String ref);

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
  Future<PassRedemption> redeem(String poiId, String ref) async {
    try {
      final data = await _client
          .rpc('merchant_pass_redeem', params: {'p_poi_id': poiId, 'p_pass_ref': ref})
          .timeout(const Duration(seconds: 20));
      // `returns public.pass_redemptions`: a single object (some versions wrap it).
      final row = data is List ? data.first : data;
      return PassRedemption.fromJson(Map<String, dynamic>.from(row as Map));
    } on PostgrestException catch (e) {
      throw RedeemException(redeemErrorFrom(e.message, e.code));
    } catch (_) {
      // Timeout or no connection: the server may or may not have done it.
      throw const RedeemException(RedeemError.network);
    }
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
