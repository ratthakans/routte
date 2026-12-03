import 'dart:async';

import 'package:flutter/foundation.dart';

import '../alerts/prefs.dart';
import '../lock/authenticator.dart';
import 'owner_backend.dart';

/// Who may open the owner areas (Money, Settings) right now.
///
/// - No PIN on the venue, or the server has no such feature: open, as before.
/// - PIN set: closed until the PIN (unlocks the server too) or, if the owner
///   turned it on for this phone, Face ID / Touch ID (this app only — bank
///   details still need the PIN, because the server can't see a face).
/// - Couldn't ask and never knew: closed. The last known answer is remembered,
///   so a network drop never opens a protected venue.
class OwnerAccess extends ChangeNotifier {
  OwnerAccess({required this.poiId, required this.backend, required this.auth, DateTime Function()? now}) : _now = now ?? DateTime.now;

  final String poiId;
  final OwnerBackend backend;
  final Authenticator auth;
  final DateTime Function() _now;

  bool? _pinSet;
  bool supported = true;
  bool biometricEnabled = false;
  DateTime? _pinUntil;
  DateTime? _faceUntil;
  Timer? _expiry;
  bool _disposed = false;

  String get _cacheKey => 'owner-pin-set:$poiId';
  String get _faceKey => 'owner-face:$poiId';

  bool get pinSet => _pinSet == true;
  bool get unknown => supported && _pinSet == null;
  bool _live(DateTime? t) => t != null && t.isAfter(_now());

  /// Owner areas may be shown.
  bool get isOpen => !supported || _pinSet == false || (pinSet && (_live(_pinUntil) || _live(_faceUntil)));

  /// The server will refuse bank details: a PIN exists and hasn't been entered.
  bool get serverLocked => supported && pinSet && !_live(_pinUntil);

  Future<void> refresh() async {
    biometricEnabled = await DevicePrefs.getBool(_faceKey, false);
    try {
      final s = await backend.pinSet(poiId);
      if (s == null) {
        supported = false;
      } else {
        supported = true;
        _pinSet = s;
        await DevicePrefs.setBool(_cacheKey, s);
      }
    } catch (_) {
      _pinSet ??= await DevicePrefs.getBoolOrNull(_cacheKey);
    }
    _notify();
  }

  Future<void> unlockWithPin(String pin) async {
    await backend.verify(poiId, pin);
    _pinUntil = _now().add(unlockFor);
    _armExpiry();
    _notify();
  }

  Future<bool> unlockWithBiometric(String reason) async {
    if (!biometricEnabled) return false;
    // Biometrics only: staff may well know the shared phone's passcode.
    if (!await auth.authenticate(reason, biometricOnly: true)) return false;
    _faceUntil = _now().add(unlockFor);
    _armExpiry();
    _notify();
    return true;
  }

  /// Turning it on requires the owner to be in (PIN) and a successful scan.
  Future<bool> setBiometric(bool on, String reason) async {
    if (on && (serverLocked || !await auth.authenticate(reason, biometricOnly: true))) return false;
    biometricEnabled = on;
    await DevicePrefs.setBool(_faceKey, on);
    _notify();
    return true;
  }

  Future<void> setPin(String password, String pin) async {
    await backend.setPin(poiId, password, pin);
    _pinSet = true;
    supported = true;
    _pinUntil = _now().add(unlockFor);
    await DevicePrefs.setBool(_cacheKey, true);
    _armExpiry();
    _notify();
  }

  /// Back to staff: owner areas close now, here and on the server.
  void lock() {
    final had = _pinUntil != null || _faceUntil != null;
    _pinUntil = null;
    _faceUntil = null;
    _expiry?.cancel();
    if (had) {
      unawaited(backend.lock(poiId));
      _notify();
    }
  }

  void _armExpiry() {
    _expiry?.cancel();
    _expiry = Timer(unlockFor, _notify);
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _expiry?.cancel();
    super.dispose();
  }
}
