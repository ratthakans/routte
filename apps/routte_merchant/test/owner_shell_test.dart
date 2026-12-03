import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';
import 'package:routte_merchant/money/demo_money.dart';
import 'package:routte_merchant/services.dart';
import 'package:routte_merchant/shell/app_shell.dart';
import 'package:routte_merchant/today/today_cache.dart';
import 'package:routte_merchant/venue/venue_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'owner_support.dart';
import 'support.dart';
import 'today_screen_test.dart' show FakeMonitor;

void main() {
  const venue = Venue(id: 'p', name: 'Café');

  Future<Widget> app(WidgetTester t, FakeOwner owner) async {
    SharedPreferences.setMockInitialValues({});
    final i18n = (await t.runAsync(() => I18n.load(sources: const [I18n.coreSource, 'assets/i18n/{lang}.json'], initialLang: 'en')))!;
    return ServicesScope(
      services: Services(owner: owner),
      child: I18nScope(
        i18n: i18n,
        child: MaterialApp(
          theme: buildTheme(),
          locale: i18n.locale,
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          supportedLocales: const [Locale('th'), Locale('en')],
          home: AppShell(
            venue: venue, venues: const [venue], onPickVenue: (_) {}, source: FakeSource(today()), money: DemoMoneySource(),
            cache: MemoryTodayCache(), monitor: FakeMonitor(), onSignOut: () async {}, onDeleteAccount: () async {},
          ),
        ),
      ),
    );
  }

  Future<void> settle(WidgetTester t) async {
    for (var i = 0; i < 4; i++) {
      await t.pump(const Duration(milliseconds: 150));
    }
  }

  testWidgets('staff keep Today and redeem; Money and Settings ask for the owner PIN; leaving relocks', (tester) async {
    tester.view.physicalSize = const Size(1200, 3600);
    addTearDown(tester.view.reset);
    final owner = FakeOwner()..pin = '123456';
    await tester.pumpWidget(await app(tester, owner));
    await settle(tester);
    expect(find.text("Guest's phone not working?"), findsOneWidget);

    await tester.tap(find.text('Money'));
    await settle(tester);
    expect(find.text('Owner only'), findsOneWidget);
    expect(find.text('Statements'.toUpperCase()), findsNothing);
    await tester.enterText(find.byType(TextField), '000000');
    await settle(tester);
    expect(find.text('Wrong PIN.'), findsOneWidget);
    await tester.enterText(find.byType(TextField), '123456');
    await settle(tester);
    expect(find.text('STATEMENTS'), findsOneWidget);

    await tester.tap(find.text('Today'));
    await settle(tester);
    expect(owner.locks, 1);
    await tester.tap(find.text('Money'));
    await settle(tester);
    expect(find.text('Owner only'), findsOneWidget);

    await tester.tap(find.text('Today'));
    await settle(tester);
    await tester.tap(find.byTooltip('Settings'));
    await settle(tester);
    expect(find.text('Owner only'), findsOneWidget);
    expect(find.text('Delete account'), findsNothing);
    expect(find.text('Sign out'), findsNothing);
    await tester.enterText(find.byType(TextField), '123456');
    await settle(tester);
    expect(find.text('Delete account'), findsOneWidget);
    expect(find.text('Change the owner PIN'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(minutes: 6));
  });

  testWidgets('without a PIN everything is open and Settings offers to set one', (tester) async {
    tester.view.physicalSize = const Size(1200, 3600);
    addTearDown(tester.view.reset);
    final owner = FakeOwner();
    await tester.pumpWidget(await app(tester, owner));
    await settle(tester);
    await tester.tap(find.byTooltip('Settings'));
    await settle(tester);
    await tester.tap(find.text('Set an owner PIN'));
    await settle(tester);
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'secret');
    await tester.enterText(fields.at(1), '123456');
    await tester.enterText(fields.at(2), '123457');
    await tester.tap(find.text('Save PIN'));
    await settle(tester);
    expect(find.text("The PINs don't match."), findsOneWidget);
    expect(owner.pin, isNull);
    await tester.enterText(fields.at(2), '123456');
    await tester.tap(find.text('Save PIN'));
    await settle(tester);
    expect(owner.pin, '123456');
    expect(find.text('Change the owner PIN'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    await tester.pump(const Duration(minutes: 6));
  });
}
