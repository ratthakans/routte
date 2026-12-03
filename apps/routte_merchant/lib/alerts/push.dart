import 'dart:async';

import 'package:flutter/services.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// The native side of notifications. The backend's `send-push` sends straight
/// to APNs, so we need the raw APNs device token — no Firebase (FCM rejects an
/// APNs token, and the SDK plus GoogleService-Info.plist would add nothing).
abstract class PushChannel {
  /// Asks permission and returns the hex APNs token, or null if refused or
  /// unavailable (e.g. a simulator without push).
  Future<String?> requestToken();

  /// Fires when a redemption push arrives while the app is open.
  Stream<void> get received;

  /// While Today is showing it plays its own chime for the same redemption, so
  /// the system sound on a foreground push is switched off.
  Future<void> setForegroundSoundSuppressed(bool suppressed);
}

class NoPush implements PushChannel {
  const NoPush();
  @override
  Future<String?> requestToken() async => null;
  @override
  Stream<void> get received => const Stream.empty();
  @override
  Future<void> setForegroundSoundSuppressed(bool suppressed) async {}
}

class NativePushChannel implements PushChannel {
  NativePushChannel() {
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'received') _received.add(null);
    });
  }

  static const _channel = MethodChannel('routte/push');
  final _received = StreamController<void>.broadcast();

  @override
  Future<String?> requestToken() async {
    try {
      return await _channel.invokeMethod<String>('register').timeout(const Duration(seconds: 30));
    } catch (_) {
      return null;
    }
  }

  @override
  Stream<void> get received => _received.stream;

  @override
  Future<void> setForegroundSoundSuppressed(bool suppressed) async {
    try {
      await _channel.invokeMethod<void>('setForegroundSoundSuppressed', suppressed);
    } catch (_) {/* not available */}
  }
}

/// Where tokens are stored.
abstract class PushBackend {
  Future<void> register(String token);

  /// Stop pushes to the signed-in account's devices.
  Future<void> unregisterAll();
}

class SupabasePushBackend implements PushBackend {
  SupabasePushBackend(this._client);
  final SupabaseClient _client;

  @override
  Future<void> register(String token) async {
    await _client.rpc('register_push_token', params: {'p_token': token, 'p_platform': 'ios', 'p_app': 'merchant'});
  }

  /// `device_tokens` has only an owner SELECT policy, so a client-side delete
  /// matches nothing and *looks* successful. The one RPC that removes tokens
  /// drops every device of this account; phones still signed in register again
  /// on their next launch. (A per-token RPC would narrow this.)
  @override
  Future<void> unregisterAll() async {
    await _client.rpc('unregister_my_push_tokens');
  }
}

/// Registers this device after sign-in and takes it off again before sign-out,
/// so a shared till doesn't keep pinging for the account that signed out.
class PushRegistrar {
  PushRegistrar(this.channel, this.backend);
  final PushChannel channel;
  final PushBackend backend;
  String? _token;

  String? get token => _token;

  Future<void> register() async {
    final t = await channel.requestToken();
    if (t == null || t.isEmpty) return;
    try {
      await backend.register(t);
      _token = t;
    } catch (_) {/* retried on the next launch */}
  }

  Future<void> unregister() async {
    if (_token == null) return;
    try {
      await backend.unregisterAll();
    } catch (_) {/* signing out must not be blocked */}
    _token = null;
  }
}
