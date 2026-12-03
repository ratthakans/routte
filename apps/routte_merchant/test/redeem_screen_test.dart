import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';
import 'package:routte_merchant/redeem/redeem_screen.dart';
import 'package:routte_merchant/today/pass_source.dart';
import 'package:routte_merchant/today/today_cache.dart';
import 'package:routte_merchant/today/today_controller.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support.dart';

void main() {
  Future<(Widget, TodayController)> build(WidgetTester tester, FakeSource src, {String? scanned, String lang = 'en'}) async {
    SharedPreferences.setMockInitialValues({});
    final i18n = (await tester.runAsync(() => I18n.load(sources: const [I18n.coreSource, 'assets/i18n/{lang}.json'], initialLang: lang)))!;
    final c = TodayController(poiId: 'p', source: src, cache: MemoryTodayCache());
    return (
      I18nScope(
        i18n: i18n,
        child: MaterialApp(
          theme: buildTheme(),
          locale: i18n.locale,
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          supportedLocales: const [Locale('th'), Locale('en')],
          home: RedeemScreen(poiId: 'p', source: src, controller: c, scan: (_) async => scanned),
        ),
      ),
      c,
    );
  }

  Future<void> settle(WidgetTester t) async {
    await t.pump();
    await t.pump(const Duration(milliseconds: 400));
  }

  testWidgets('types a ref, confirms once, shows what to serve', (tester) async {
    final src = FakeSource(today(redeemed: []));
    final (w, c) = await build(tester, src);
    await tester.pumpWidget(w);
    await c.refresh();
    await settle(tester);
    // an incomplete ref can't be sent
    await tester.enterText(find.byType(TextField), 'a1b2');
    await tester.pump();
    expect(tester.widget<FilledButton>(find.byType(FilledButton).first).onPressed, isNull);

    await tester.enterText(find.byType(TextField), 'a1b2-c3d4');
    await tester.pump();
    expect(find.text('A1B2-C3D4'), findsOneWidget); // shown as the wallet shows it
    await tester.tap(find.widgetWithText(FilledButton, 'Redeem'));
    await settle(tester);
    expect(find.text('Redeem pass A1B2C3D4?'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Redeem').last);
    await settle(tester);
    expect(src.redeemCalls, ['A1B2C3D4']);
    expect(find.text('Redeemed — serve this'), findsOneWidget);
    expect(find.text('Pour-over coffee'), findsOneWidget);
    expect(find.textContaining('฿180'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    c.dispose();
  });

  testWidgets('cancelling the confirmation sends nothing', (tester) async {
    final src = FakeSource(today());
    final (w, c) = await build(tester, src);
    await tester.pumpWidget(w);
    await tester.enterText(find.byType(TextField), 'A1B2C3D4');
    await tester.pump();
    await tester.tap(find.widgetWithText(FilledButton, 'Redeem'));
    await settle(tester);
    await tester.tap(find.text('Cancel'));
    await settle(tester);
    expect(src.redeemCalls, isEmpty);
    await tester.pumpWidget(const SizedBox());
    c.dispose();
  });

  testWidgets('a scanned ref goes to the same confirmation; refusals read in the staff language', (tester) async {
    final src = FakeSource(today())..redeemError = RedeemError.alreadyRedeemed;
    final (w, c) = await build(tester, src, scanned: 'A1B2C3D4', lang: 'th');
    await tester.pumpWidget(w);
    await tester.tap(find.text('สแกน QR'));
    await settle(tester);
    await tester.tap(find.widgetWithText(FilledButton, 'ใช้สิทธิ์').last);
    await settle(tester);
    expect(src.redeemCalls, ['A1B2C3D4']);
    expect(find.textContaining('ใช้สิทธิ์ที่ร้านคุณไปแล้ว'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    c.dispose();
  });

  testWidgets('a second tap while one is on the wire sends nothing more', (tester) async {
    final src = FakeSource(today())..redeemGate = Completer<void>();
    final (w, c) = await build(tester, src);
    await tester.pumpWidget(w);
    await tester.enterText(find.byType(TextField), 'A1B2C3D4');
    await tester.pump();
    await tester.tap(find.widgetWithText(FilledButton, 'Redeem'));
    await settle(tester);
    await tester.tap(find.widgetWithText(FilledButton, 'Redeem').last);
    await settle(tester);
    // button now shows the spinner and is disabled
    expect(tester.widget<FilledButton>(find.byType(FilledButton).first).onPressed, isNull);
    await tester.testTextInput.receiveAction(TextInputAction.go);
    await settle(tester);
    expect(src.redeemCalls.length, 1);
    src.redeemGate!.complete();
    await settle(tester);
    await tester.pumpWidget(const SizedBox());
    c.dispose();
  });

  testWidgets('offline: redeem and scan are disabled and say why', (tester) async {
    final src = FakeSource(today());
    final (w, c) = await build(tester, src);
    await tester.pumpWidget(w);
    await c.setOnline(false);
    await tester.enterText(find.byType(TextField), 'A1B2C3D4');
    await settle(tester);
    expect(find.text("You're offline. Redeeming needs a connection."), findsOneWidget);
    expect(tester.widget<FilledButton>(find.byType(FilledButton).first).onPressed, isNull);
    await tester.pumpWidget(const SizedBox());
    c.dispose();
  });
}
