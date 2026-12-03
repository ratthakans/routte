import 'package:flutter_test/flutter_test.dart';
import 'package:routte_merchant/alerts/push.dart';

class FakeChannel extends NoPush {
  FakeChannel(this.token);
  final String? token;
  @override
  Future<String?> requestToken() async => token;
}

class FakeBackend implements PushBackend {
  final registered = <String>[];
  int removals = 0;
  bool fail = false;
  @override
  Future<void> register(String t) async {
    if (fail) throw Exception('x');
    registered.add(t);
  }

  @override
  Future<void> unregisterAll() async {
    if (fail) throw Exception('x');
    removals++;
  }
}

void main() {
  test('registers this device and takes the account off push once on sign-out', () async {
    final b = FakeBackend();
    final r = PushRegistrar(FakeChannel('abc123'), b);
    await r.register();
    expect(b.registered, ['abc123']);
    await r.unregister();
    expect(b.removals, 1);
    await r.unregister();
    expect(b.removals, 1);
  });

  test('permission refused or no push (simulator): nothing is sent', () async {
    final b = FakeBackend();
    final r = PushRegistrar(FakeChannel(null), b);
    await r.register();
    await r.unregister();
    expect(b.registered, isEmpty);
    expect(b.removals, 0);
  });

  test('a backend failure never blocks the counter or sign-out', () async {
    final b = FakeBackend()..fail = true;
    final r = PushRegistrar(FakeChannel('t'), b);
    await r.register();
    await r.unregister();
    expect(r.token, isNull);
  });
}
