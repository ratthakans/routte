import 'package:routte_merchant/lock/authenticator.dart';
import 'package:routte_merchant/owner/owner_backend.dart';

class FakeOwner implements OwnerBackend {
  String? pin;
  bool failStatus = false;
  int locks = 0;
  @override
  Future<bool?> pinSet(String poiId) async {
    if (failStatus) throw Exception('offline');
    return pin != null;
  }

  @override
  Future<void> verify(String poiId, String p) async {
    if (p != pin) throw const OwnerException(OwnerError.wrongPin);
  }

  @override
  Future<void> setPin(String poiId, String password, String p) async {
    if (password != 'secret') throw const OwnerException(OwnerError.wrongPassword);
    pin = p;
  }

  @override
  Future<void> lock(String poiId) async => locks++;
}

class FakeFace implements Authenticator {
  final biometricOnly = <bool>[];
  @override
  Future<bool> available() async => true;
  @override
  Future<bool> authenticate(String reason, {bool biometricOnly = false}) async {
    this.biometricOnly.add(biometricOnly);
    return true;
  }
}
