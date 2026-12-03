import 'package:local_auth/local_auth.dart';

/// Face ID / Touch ID, falling back to the device passcode.
abstract class Authenticator {
  Future<bool> available();
  Future<bool> authenticate(String reason);
}

class NoAuthenticator implements Authenticator {
  const NoAuthenticator();
  @override
  Future<bool> available() async => false;
  @override
  Future<bool> authenticate(String reason) async => false;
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
  Future<bool> authenticate(String reason) async {
    try {
      return await _auth.authenticate(localizedReason: reason, persistAcrossBackgrounding: true);
    } catch (_) {
      return false;
    }
  }
}
