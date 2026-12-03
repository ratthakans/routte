import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

enum PushStatus { unsupported, notAsked, on, off }

/// Push through APNs directly — the same path as v1.0: the raw device token is
/// stored with `register_push_token` (device_tokens) and the `send-push` edge
/// function talks to Apple. No Firebase, no plugin: a small native channel in
/// AppDelegate.swift. The system prompt only appears when the traveller asks for
/// notifications; afterwards the token is refreshed quietly.
class Push {
  Push._();
  static const _ch = MethodChannel('to.routte.app/push');

  static bool get _ios =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

  static Future<PushStatus> status() async {
    if (!_ios) return PushStatus.unsupported;
    try {
      return switch (await _ch.invokeMethod<String>('status')) {
        'authorized' => PushStatus.on,
        'notDetermined' => PushStatus.notAsked,
        _ => PushStatus.off,
      };
    } catch (_) {
      return PushStatus.unsupported;
    }
  }

  /// Asks (the first time), registers with APNs and saves the token.
  /// False when refused or when anything on the way fails.
  static Future<bool> enable() => _register(prompt: true);

  /// On launch and return to the app: re-save the token if already allowed.
  static Future<void> refresh() async {
    if (await status() == PushStatus.on) await _register(prompt: false);
  }

  static Future<bool> _register({required bool prompt}) async {
    if (!_ios) return false;
    try {
      final token = await _ch.invokeMethod<String>('register', {
        'prompt': prompt,
      });
      if (token == null || token.isEmpty) return false;
      final c = Supabase.instance.client;
      if (c.auth.currentUser == null) return false;
      final r = await c.rpc(
        'register_push_token',
        params: {'p_token': token, 'p_platform': 'ios', 'p_app': 'member'},
      );
      return r is Map && r['ok'] == true;
    } catch (e) {
      debugPrint('push registration failed: $e');
      return false;
    }
  }

  /// Before signing out, so this phone stops receiving the account's pushes.
  static Future<void> unregister() async {
    try {
      await Supabase.instance.client.rpc('unregister_my_push_tokens');
    } catch (_) {
      /* best effort, as in v1.0 */
    }
  }
}
