import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';
import 'package:routte_merchant/alerts/push.dart';
import 'package:routte_merchant/alerts/sound.dart';
import 'package:routte_merchant/lock/authenticator.dart';
import 'package:routte_merchant/lock/lock_gate.dart';
import 'package:routte_merchant/services.dart';
import 'package:routte_merchant/today/today_cache.dart';
import 'package:routte_merchant/today/today_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support.dart';
import 'today_screen_test.dart' show FakeMonitor;

class CountingSound implements ArrivalSound {
  int plays = 0;
  @override
  Future<void> play() async => plays++;
}

class FakePush implements PushChannel {
  final controller = StreamController<void>.broadcast();
  final suppressed = <bool>[];
  @override
  Future<String?> requestToken() async => null;
  @override
  Stream<void> get received => controller.stream;
  @override
  Future<void> setForegroundSoundSuppressed(bool s) async => suppressed.add(s);
}

class FakeAuth implements Authenticator {
  bool ok = false;
  int asks = 0;
  @override
  Future<bool> available() async => true;
  @override
  Future<bool> authenticate(String reason, {bool biometricOnly = false}) async {
    asks++;
    return ok;
  }
}

void main() {
  Future<I18n> load(WidgetTester t) async =>
      (await t.runAsync(() => I18n.load(sources: const [I18n.coreSource, 'assets/i18n/{lang}.json'], initialLang: 'en')))!;

  Widget wrap(I18n i18n, Services services, Widget home) => ServicesScope(
    services: services,
    child: I18nScope(
      i18n: i18n,
      child: MaterialApp(
        theme: buildTheme(),
        locale: i18n.locale,
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        supportedLocales: const [Locale('th'), Locale('en')],
        home: home,
      ),
    ),
  );

  Future<void> settle(WidgetTester t) async {
    await t.pump();
    await t.pump(const Duration(milliseconds: 100));
  }

  testWidgets('one chime per new redemption; a push only triggers a refetch', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final i18n = await load(tester);
    final sound = CountingSound();
    final push = FakePush();
    final src = FakeSource(today(redeemed: [redemption('r1')]));
    await tester.pumpWidget(wrap(i18n, Services(sound: sound, push: push),
        TodayScreen(poiId: 'p', venueName: 'Café', source: src, cache: MemoryTodayCache(), monitor: FakeMonitor(), keepAwake: (_) {})));
    await settle(tester);
    expect(sound.plays, 0); // the first load is not an arrival
    expect(push.suppressed, [true]);

    src.data = today(redeemed: [redemption('r2'), redemption('r1')]);
    push.controller.add(null); // foreground push
    await settle(tester);
    src.emitChange(); // and the realtime event for the same redemption
    await settle(tester);
    expect(sound.plays, 1);

    await tester.pumpWidget(const SizedBox());
    expect(push.suppressed, [true, false]);
  });

  testWidgets('with the lock on, the app is covered until unlock; short absences do not relock', (tester) async {
    SharedPreferences.setMockInitialValues({'biometric-lock': true});
    final i18n = await load(tester);
    final auth = FakeAuth();
    var now = DateTime(2026, 12, 3, 10);
    await tester.pumpWidget(wrap(i18n, Services(auth: auth),
        LockGate(onSignOut: () async {}, now: () => now, child: const Scaffold(body: Text('SECRET')))));
    await settle(tester);
    expect(find.text('Locked'), findsOneWidget);
    auth.ok = true;
    await tester.tap(find.text('Unlock'));
    await settle(tester);
    expect(find.text('Locked'), findsNothing);

    void away(Duration d) {
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      now = now.add(d);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    }

    auth.ok = false;
    away(const Duration(seconds: 10));
    await settle(tester);
    expect(find.text('Locked'), findsNothing);
    away(const Duration(minutes: 5));
    await settle(tester);
    expect(find.text('Locked'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('lock off (default): no cover, no prompt', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final i18n = await load(tester);
    final auth = FakeAuth();
    await tester.pumpWidget(wrap(i18n, Services(auth: auth), LockGate(onSignOut: () async {}, child: const Scaffold(body: Text('OPEN')))));
    await settle(tester);
    expect(find.text('OPEN'), findsOneWidget);
    expect(auth.asks, 0);
  });
}
