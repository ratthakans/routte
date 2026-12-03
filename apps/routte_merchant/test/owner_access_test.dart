import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:routte_merchant/lock/authenticator.dart';
import 'package:routte_merchant/owner/owner_access.dart';
import 'package:routte_merchant/owner/owner_backend.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'owner_support.dart';

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  OwnerAccess make(FakeOwner b, {FakeFace? face, DateTime Function()? now}) =>
      OwnerAccess(poiId: 'p', backend: b, auth: face ?? FakeFace(), now: now);

  test('no PIN, or no such feature on the server: open as before', () async {
    final a = make(FakeOwner()..pin = null);
    await a.refresh();
    expect(a.isOpen, isTrue);
    final u = OwnerAccess(poiId: 'p', backend: const UnsupportedOwnerBackend(), auth: const NoAuthenticator());
    await u.refresh();
    expect(u.supported, isFalse);
    expect(u.isOpen, isTrue);
  });

  test('with a PIN: closed until the right one; wrong ones are refused', () async {
    final a = make(FakeOwner()..pin = '123456');
    await a.refresh();
    expect(a.isOpen, isFalse);
    await expectLater(a.unlockWithPin('000000'), throwsA(isA<OwnerException>()));
    expect(a.isOpen, isFalse);
    await a.unlockWithPin('123456');
    expect(a.isOpen, isTrue);
    expect(a.serverLocked, isFalse);
  });

  test('an unlock ends after five minutes, and on lock()', () {
    fakeAsync((fa) {
      var now = DateTime(2026, 12, 3, 10);
      final b = FakeOwner()..pin = '123456';
      final a = make(b, now: () => now);
      a.refresh();
      fa.flushMicrotasks();
      a.unlockWithPin('123456');
      fa.flushMicrotasks();
      expect(a.isOpen, isTrue);
      now = now.add(const Duration(minutes: 5, seconds: 1));
      fa.elapse(const Duration(minutes: 5, seconds: 1));
      expect(a.isOpen, isFalse);
      a.unlockWithPin('123456');
      fa.flushMicrotasks();
      a.lock();
      fa.flushMicrotasks();
      expect(a.isOpen, isFalse);
      expect(b.locks, 1);
      a.dispose();
    });
  });

  test('Face ID is biometric only, off by default, and never lifts the server lock', () async {
    final face = FakeFace();
    final a = make(FakeOwner()..pin = '123456', face: face);
    await a.refresh();
    expect(await a.unlockWithBiometric('r'), isFalse); // not turned on
    expect(await a.setBiometric(true, 'r'), isFalse); // can't turn on while locked
    await a.unlockWithPin('123456');
    expect(await a.setBiometric(true, 'r'), isTrue);
    a.lock();
    expect(await a.unlockWithBiometric('r'), isTrue);
    expect(a.isOpen, isTrue);
    expect(a.serverLocked, isTrue); // bank details still need the PIN
    expect(face.biometricOnly.every((v) => v), isTrue);
  });

  test('if the server cannot be asked: closed when never known, remembered otherwise', () async {
    final b = FakeOwner()..failStatus = true;
    final first = make(b);
    await first.refresh();
    expect(first.unknown, isTrue);
    expect(first.isOpen, isFalse);

    b
      ..failStatus = false
      ..pin = '123456';
    await first.refresh();
    b.failStatus = true;
    final later = make(b);
    await later.refresh();
    expect(later.pinSet, isTrue);
    expect(later.isOpen, isFalse);
  });

  test('setting a PIN needs the account password', () async {
    final a = make(FakeOwner());
    await a.refresh();
    await expectLater(a.setPin('nope', '123456'), throwsA(isA<OwnerException>()));
    expect(a.pinSet, isFalse);
    await a.setPin('secret', '123456');
    expect(a.pinSet, isTrue);
    expect(a.isOpen, isTrue);
  });

  test('maps the server codes', () {
    expect(ownerErrorFrom('password_required'), OwnerError.passwordRequired);
    expect(ownerErrorFrom('too_many'), OwnerError.tooMany);
    expect(ownerErrorFrom('anything else'), OwnerError.unknown);
  });
}
