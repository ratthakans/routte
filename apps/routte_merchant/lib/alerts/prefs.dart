import 'package:shared_preferences/shared_preferences.dart';

/// Per-device counter preferences.
class DevicePrefs {
  static const soundKey = 'arrival-sound';
  static const lockKey = 'biometric-lock';

  static Future<bool> getBool(String key, bool fallback) async {
    try {
      return (await SharedPreferences.getInstance()).getBool(key) ?? fallback;
    } catch (_) {
      return fallback;
    }
  }

  static Future<void> setBool(String key, bool v) async {
    try {
      await (await SharedPreferences.getInstance()).setBool(key, v);
    } catch (_) {/* best effort */}
  }
}
