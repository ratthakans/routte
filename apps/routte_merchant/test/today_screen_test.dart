import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';
import 'package:routte_merchant/core/connectivity.dart';
import 'package:routte_merchant/today/today_cache.dart';
import 'package:routte_merchant/today/today_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support.dart';

class FakeMonitor implements OnlineMonitor {
  final _c = StreamController<bool>.broadcast();
  bool value = true;
  @override
  Future<bool> current() async => value;
  @override
  Stream<bool> get changes => _c.stream;
  void set(bool v) { value = v; _c.add(v); }
}

Future<Widget> app(FakeSource src, FakeMonitor mon, List<bool> wake, {String lang = 'en'}) async {
  SharedPreferences.setMockInitialValues({});
  final i18n = await I18n.load(sources: const [I18n.coreSource, 'assets/i18n/{lang}.json'], initialLang: lang);
  return I18nScope(
    i18n: i18n,
    child: MaterialApp(
      theme: buildTheme(),
      themeMode: ThemeMode.dark,
      locale: i18n.locale,
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      supportedLocales: const [Locale('th'), Locale('en')],
      home: TodayScreen(
        poiId: 'p', venueName: 'Café', source: src, cache: MemoryTodayCache(), monitor: mon,
        keepAwake: wake.add, onOpenSettings: () {},
      ),
    ),
  );
}

void main() {
  testWidgets('shows what to serve, the counter and the live list; keeps the screen awake while open', (tester) async {
    final src = FakeSource(today(redeemed: [redemption('r1')], active: 3));
    final wake = <bool>[];
    await tester.pumpWidget((await tester.runAsync(() => app(src, FakeMonitor(), wake)))!);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));

    expect(find.text('Pour-over coffee'), findsWidgets);
    expect(find.text('1 served today · 3 passes still to come'), findsOneWidget);
    expect(find.text('Worth ฿180 to you today'), findsOneWidget);
    expect(find.text('09:12'), findsOneWidget); // 02:12 UTC in Bangkok
    expect(wake, [true]);

    await tester.pumpWidget(const SizedBox());
    expect(wake, [true, false]);
  });

  testWidgets('a redemption arriving live updates the counter', (tester) async {
    final src = FakeSource(today(redeemed: [redemption('r1')], active: 3));
    await tester.pumpWidget((await tester.runAsync(() => app(src, FakeMonitor(), [])))!);
    await tester.pump();
    src.data = today(redeemed: [redemption('r2', at: DateTime.utc(2026, 12, 2, 3)), redemption('r1')], active: 2);
    src.setLive(true);
    src.emitChange();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('2 served today · 2 passes still to come'), findsOneWidget);
    expect(find.text('Live'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('offline shows the strip with the last update time and does not fetch', (tester) async {
    final src = FakeSource(today());
    final mon = FakeMonitor()..value = false;
    await tester.pumpWidget((await tester.runAsync(() => app(src, mon, [])))!);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text("You're offline"), findsOneWidget);
    expect(src.fetches, 0);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('Thai UI, and a failed first load shows Retry instead of an empty list', (tester) async {
    final src = FakeSource(today())..failWith = Exception('x');
    await tester.pumpWidget((await tester.runAsync(() => app(src, FakeMonitor(), [], lang: 'th')))!);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('โหลดพาสวันนี้ไม่ได้ ตรวจสอบการเชื่อมต่อ'), findsOneWidget);
    expect(find.text('ลองใหม่'), findsOneWidget);
    src.failWith = null;
    await tester.tap(find.text('ลองใหม่'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('กาแฟดริป'), findsWidgets);
    await tester.pumpWidget(const SizedBox());
  });
}
