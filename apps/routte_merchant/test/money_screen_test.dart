import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';
import 'package:routte_merchant/money/money_models.dart';
import 'package:routte_merchant/money/money_screen.dart';
import 'package:routte_merchant/money/money_source.dart';
import 'package:routte_merchant/today/pass_models.dart';
import 'package:shared_preferences/shared_preferences.dart';

class FakeMoney implements MoneySource {
  PayoutAccount? acct;
  AccountError? saveError;
  Object? failLines;
  final saved = <PayoutAccount>[];
  List<PayoutLine> data = [
    for (var i = 0; i < 3; i++)
      PayoutLine(runId: 'r', stopId: 's1', amountSatang: 18000, isClawback: false, createdAt: DateTime.utc(2026, 12, 15),
          periodStart: DateTime.utc(2026, 12, 1), periodEnd: DateTime.utc(2026, 12, 14), status: 'locked'),
    PayoutLine(runId: 'r', stopId: 's1', amountSatang: -18000, isClawback: true, createdAt: DateTime.utc(2026, 12, 15),
        periodStart: DateTime.utc(2026, 12, 1), periodEnd: DateTime.utc(2026, 12, 14), status: 'locked'),
  ];

  @override
  Future<List<PayoutLine>> lines(String poiId) async {
    if (failLines != null) throw failLines!;
    return data;
  }

  @override
  Future<List<PassRedemption>> history(String p, DateTime from, DateTime to) async => [
    PassRedemption(id: '1', stopId: 's1', redeemedAt: DateTime.utc(2026, 12, 2, 3), merchantBudgetSatang: 18000),
  ];

  @override
  Future<Map<String, StopLabel>> stopLabels(String p) async => const {'s1': StopLabel(menuTh: 'กาแฟ', menuEn: 'Coffee set')};

  @override
  Future<PayoutAccount?> account(String p) async => acct;

  @override
  Future<void> saveAccount(String p, PayoutAccount a) async {
    if (saveError != null) throw AccountException(saveError!);
    saved.add(a);
    acct = a;
  }
}

void main() {
  Future<Widget> app(WidgetTester tester, FakeMoney src, {String lang = 'en'}) async {
    SharedPreferences.setMockInitialValues({});
    final i18n = (await tester.runAsync(() => I18n.load(sources: const [I18n.coreSource, 'assets/i18n/{lang}.json'], initialLang: lang)))!;
    return I18nScope(
      i18n: i18n,
      child: MaterialApp(
        theme: buildTheme(),
        locale: i18n.locale,
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        supportedLocales: const [Locale('th'), Locale('en')],
        home: MoneyScreen(poiId: 'p', venueName: 'Café', source: src, now: () => DateTime.utc(2026, 12, 3)),
      ),
    );
  }

  Future<void> settle(WidgetTester t) async {
    await t.pump();
    await t.pump(const Duration(milliseconds: 400));
  }

  testWidgets('shows the statement with its adjustment and net, and no tax lines', (tester) async {
    tester.view.physicalSize = const Size(1200, 3600);
    addTearDown(tester.view.reset);
    await tester.pumpWidget(await app(tester, FakeMoney()));
    await settle(tester);
    expect(find.text('1–14 Dec 2026'), findsOneWidget);
    expect(find.text('Approved'), findsOneWidget);
    expect(find.text('3 × ฿180'), findsOneWidget);
    expect(find.text('Adjustment (refund or void)'), findsOneWidget);
    expect(find.text('−฿180'), findsOneWidget);
    expect(find.text('Net · 3 redemptions'), findsOneWidget);
    expect(find.text('฿360'), findsWidgets);
    expect(find.text('2 Dec'), findsOneWidget);
    for (final word in ['Withholding', 'WHT', 'VAT', 'หัก ณ ที่จ่าย', 'ภาษีมูลค่าเพิ่ม']) {
      expect(find.textContaining(word), findsNothing, reason: word);
    }
  });

  testWidgets('add bank details: validates, saves, and shows them masked', (tester) async {
    tester.view.physicalSize = const Size(1200, 3600);
    addTearDown(tester.view.reset);
    final src = FakeMoney();
    await tester.pumpWidget(await app(tester, src));
    await settle(tester);
    await tester.tap(find.text('Add your bank account'));
    await settle(tester);
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await settle(tester);
    expect(src.saved, isEmpty);
    expect(find.text('Required'), findsWidgets);
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'KBank');
    await tester.enterText(fields.at(1), 'Cafe Co');
    await tester.enterText(fields.at(2), '12345');
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await settle(tester);
    expect(find.text('Check the account number.'), findsOneWidget);
    await tester.enterText(fields.at(2), '123-4-56789-0');
    await tester.tap(find.widgetWithText(FilledButton, 'Save'));
    await settle(tester);
    await settle(tester);
    expect(src.saved.single.accountNo, '123-4-56789-0');
    expect(src.saved.single.taxId, isNull);
    expect(find.text('KBank · •••• 7890'), findsOneWidget);
  });

  testWidgets('a refusal reads in Thai; a failed load shows Retry, not an empty statement', (tester) async {
    tester.view.physicalSize = const Size(1200, 3600);
    addTearDown(tester.view.reset);
    final src = FakeMoney()..failLines = Exception('x');
    await tester.pumpWidget(await app(tester, src, lang: 'th'));
    await settle(tester);
    expect(find.text('โหลดข้อมูลรายได้ไม่ได้ ตรวจสอบการเชื่อมต่อ'), findsOneWidget);
    expect(find.text('ยังไม่มีใบสรุป จัดทำทุกสองสัปดาห์'), findsNothing);
    src.failLines = null;
    src.saveError = AccountError.notStaff;
    await tester.tap(find.text('ลองใหม่'));
    await settle(tester);
    await tester.tap(find.text('เพิ่มบัญชีธนาคาร'));
    await settle(tester);
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'กสิกร');
    await tester.enterText(fields.at(1), 'ร้าน');
    await tester.enterText(fields.at(2), '1234567890');
    await tester.tap(find.widgetWithText(FilledButton, 'บันทึก'));
    await settle(tester);
    expect(find.text('บัญชีนี้ไม่ใช่พนักงานของร้านนี้'), findsOneWidget);
  });
}
