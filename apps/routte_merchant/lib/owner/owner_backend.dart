import 'package:supabase_flutter/supabase_flutter.dart';

/// Why an owner-PIN call refused.
enum OwnerError { wrongPin, tooMany, noPin, passwordRequired, wrongPassword, badPin, notOwner, network, unknown }

class OwnerException implements Exception {
  const OwnerException(this.error);
  final OwnerError error;
  @override
  String toString() => 'OwnerException(${error.name})';
}

/// The server side of staff access (migration 20261207090000_merchant_owner_pin).
abstract class OwnerBackend {
  /// Whether the venue has an owner PIN; null when the server doesn't have the
  /// feature yet. Throws if it couldn't ask.
  Future<bool?> pinSet(String poiId);

  /// Unlocks this sign-in session on the server for [unlockFor]. Throws [OwnerException].
  Future<void> verify(String poiId, String pin);

  /// Sets or replaces the PIN. Needs the account password (a fresh sign-in).
  Future<void> setPin(String poiId, String password, String pin);

  Future<void> lock(String poiId);
}

/// How long the server honours an unlock; the app closes the doors at the same time.
const unlockFor = Duration(minutes: 5);

class UnsupportedOwnerBackend implements OwnerBackend {
  const UnsupportedOwnerBackend();
  @override
  Future<bool?> pinSet(String poiId) async => null;
  @override
  Future<void> verify(String poiId, String pin) async => throw const OwnerException(OwnerError.unknown);
  @override
  Future<void> setPin(String poiId, String password, String pin) async => throw const OwnerException(OwnerError.unknown);
  @override
  Future<void> lock(String poiId) async {}
}

OwnerError ownerErrorFrom(String? code) => switch (code) {
  'wrong_pin' => OwnerError.wrongPin,
  'too_many' => OwnerError.tooMany,
  'no_pin' => OwnerError.noPin,
  'password_required' => OwnerError.passwordRequired,
  'bad_pin' => OwnerError.badPin,
  'not_owner' => OwnerError.notOwner,
  _ => OwnerError.unknown,
};

class SupabaseOwnerBackend implements OwnerBackend {
  SupabaseOwnerBackend(this._client);
  final SupabaseClient _client;

  @override
  Future<bool?> pinSet(String poiId) async {
    try {
      final r = await _client.rpc('merchant_owner_pin_status', params: {'p_poi_id': poiId}).timeout(const Duration(seconds: 10));
      return (r as Map)['set'] == true;
    } on PostgrestException catch (e) {
      if (e.code == 'PGRST202') return null; // migration not applied
      rethrow;
    }
  }

  Future<T> _guard<T>(Future<T> Function() f) async {
    try {
      return await f().timeout(const Duration(seconds: 20));
    } on OwnerException {
      rethrow;
    } on PostgrestException catch (e) {
      throw OwnerException(ownerErrorFrom(e.message));
    } catch (_) {
      throw const OwnerException(OwnerError.network);
    }
  }

  @override
  Future<void> verify(String poiId, String pin) => _guard(() async {
    final r = await _client.rpc('merchant_verify_owner_pin', params: {'p_poi_id': poiId, 'p_pin': pin});
    final m = r as Map;
    if (m['ok'] != true) throw OwnerException(ownerErrorFrom(m['error'] as String?));
  });

  @override
  Future<void> setPin(String poiId, String password, String pin) => _guard(() async {
    final email = _client.auth.currentUser?.email;
    if (email == null) throw const OwnerException(OwnerError.notOwner);
    try {
      // A password sign-in from the last few minutes is what the server asks for.
      await _client.auth.signInWithPassword(email: email, password: password);
    } on AuthException {
      throw const OwnerException(OwnerError.wrongPassword);
    }
    await _client.rpc('merchant_set_owner_pin', params: {'p_poi_id': poiId, 'p_pin': pin});
  });

  @override
  Future<void> lock(String poiId) async {
    try {
      await _client.rpc('merchant_owner_lock', params: {'p_poi_id': poiId}).timeout(const Duration(seconds: 10));
    } catch (_) {/* it expires on its own */}
  }
}

/// In-memory stand-in for demo mode.
class DemoOwnerBackend implements OwnerBackend {
  String? _pin;
  @override
  Future<bool?> pinSet(String poiId) async => _pin != null;
  @override
  Future<void> verify(String poiId, String pin) async {
    if (pin != _pin) throw const OwnerException(OwnerError.wrongPin);
  }

  @override
  Future<void> setPin(String poiId, String password, String pin) async => _pin = pin;
  @override
  Future<void> lock(String poiId) async {}
}
