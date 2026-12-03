import 'package:local_auth/local_auth.dart';

/// Face ID / Touch ID, falling back to the device passcode.
abstract class Authenticator {
  Future<bool> available();
  /// [biometricOnly] refuses the device-passcode fallback.
  Future<bool> authenticate(String reason, {bool biometricOnly = false});
}

class NoAuthenticator implements Authenticator {
  const NoAuthenticator();
  @override
  Future<bool> available() async => false;
  @override
  Future<bool> authenticate(String reason, {bool biometricOnly = false}) async => false;
}

class LocalAuthenticator implements Authenticator {
  final _auth = LocalAuthentication();

  @override
  Future<bool> available() async {
    try {
      return await _auth.isDeviceSupported();
    } catch (_) {
      return false;
    }
  }

  @override
  Future<bool> authenticate(String reason, {bool biometricOnly = false}) async {
    try {
      return await _auth.authenticate(localizedReason: reason, biometricOnly: biometricOnly, persistAcrossBackgrounding: true);
    } catch (_) {
      return false;
    }
  }
}
