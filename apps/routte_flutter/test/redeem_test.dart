import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';
import 'package:routte_flutter/core/strings.dart';
import 'package:routte_flutter/pass/pass_api.dart';
import 'package:routte_flutter/pass/redeem_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';

final _stop = PassStop(
  id: 's2',
  position: 2,
  timeSlot: '10:30',
  title: 'Pull your own print',
  menu: 'Block-print a postcard + tea',
  why: '',
  venue: 'Sample Print Studio',
  storeValueSatang: 35000,
);

PassWallet _wallet({DateTime? redeemedAt, bool cached = false}) => PassWallet(
  status: 'paid',
  buyerName: null,
  expiresAt: null,
  validFrom: null,
  title: 'Sample pass',
  area: 'Old Town',
  city: 'Phuket',
  storeValueSatang: 35000,
  cached: cached,
  notes: const {},
  stops: [
    PassStop(
      id: 's2',
      position: 2,
      timeSlot: '10:30',
      title: 'Pull your own print',
      menu: 'Block-print a postcard + tea',
      why: '',
      venue: 'Sample Print Studio',
      storeValueSatang: 35000,
      redeemedAt: redeemedAt,
    ),
  ],
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  // The proof screen never stops moving, so no pumpAndSettle.
  Future<void> settle(WidgetTester t) async {
    for (var i = 0; i < 5; i++) {
      await t.pump(const Duration(milliseconds: 200));
    }
  }

  Future<void> open(
    WidgetTester t, {
    required List<PassResult<DateTime>> answers,
    PassWallet? wallet,
  }) async {
    SharedPreferences.setMockInitialValues({'routte-lang': 'en'});
    t.view.physicalSize = const Size(1206, 2622);
    t.view.devicePixelRatio = 3;
    addTearDown(t.view.reset);
    final i18n = (await t.runAsync(loadStrings))!;
    await t.pumpWidget(
      I18nScope(
        i18n: i18n,
        child: MaterialApp(
          theme: buildTheme(),
          locale: i18n.locale,
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          supportedLocales: const [Locale('th'), Locale('en')],
          home: RedeemScreen(
            token: 'mock-token',
            stop: _stop,
            total: 4,
            passRef: 'ABC123',
            redeem: () async => answers.removeAt(0),
            reload: () async => wallet == null
                ? PassResult.fail('network')
                : PassResult.ok(wallet),
          ),
        ),
      ),
    );
    await settle(t);
  }

  Future<void> slide(WidgetTester t) async {
    await t.drag(
      find.byIcon(Icons.keyboard_double_arrow_right),
      const Offset(600, 0),
    );
    await settle(t);
  }

  Future<void> withStaff(WidgetTester t) async {
    await t.tap(find.text('I’m with staff'));
    await settle(t);
  }

  testWidgets('with staff, slide, then the proof screen', (t) async {
    await open(t, answers: [PassResult.ok(DateTime.now())]);
    expect(find.byIcon(Icons.keyboard_double_arrow_right), findsNothing);
    await withStaff(t);
    expect(find.text('Redeemed'), findsNothing);
    await slide(t);
    expect(find.text('Redeemed'), findsOneWidget);
    expect(find.text('Sample Print Studio'), findsOneWidget);
    expect(find.text('Stop 2 of 4'), findsOneWidget);
    expect(find.text('Block-print a postcard + tea'), findsOneWidget);
    expect(find.textContaining('s ago'), findsOneWidget);
    expect(t.hasRunningAnimations, isTrue);
  });

  testWidgets('the proof clock keeps running', (t) async {
    await open(t, answers: [PassResult.ok(DateTime.now())]);
    await withStaff(t);
    await slide(t);
    String clock() => t
        .widget<Text>(find.byKey(const Key('proof-clock')))
        .textSpan!
        .toPlainText();
    final before = clock();
    await t.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 1100)),
    );
    await t.pump(const Duration(milliseconds: 16));
    expect(clock(), isNot(before));
  });

  testWidgets('a short slide does nothing', (t) async {
    await open(t, answers: []);
    await withStaff(t);
    await t.drag(
      find.byIcon(Icons.keyboard_double_arrow_right),
      const Offset(100, 0),
    );
    await settle(t);
    expect(find.text('Redeemed'), findsNothing);
  });

  testWidgets('no signal: no proof, and the slider is ready again', (t) async {
    await open(
      t,
      answers: [PassResult.fail('network'), PassResult.ok(DateTime.now())],
    );
    await withStaff(t);
    await slide(t);
    expect(find.text('Redeemed'), findsNothing);
    expect(find.textContaining('We couldn’t confirm it'), findsOneWidget);
    await slide(t);
    expect(find.text('Redeemed'), findsOneWidget);
  });

  testWidgets('a lost answer that did redeem still shows the proof', (t) async {
    await open(
      t,
      answers: [
        PassResult.fail('network'),
        PassResult.fail('already_redeemed'),
      ],
      wallet: _wallet(redeemedAt: DateTime.now()),
    );
    await withStaff(t);
    await slide(t);
    await slide(t);
    expect(find.text('Redeemed'), findsOneWidget);
  });

  for (final c in [
    ('redeemed long before', _wallet(redeemedAt: DateTime.utc(2020))),
    ('only a saved wallet', _wallet(redeemedAt: DateTime.now(), cached: true)),
  ]) {
    testWidgets('already redeemed, ${c.$1}: no proof', (t) async {
      await open(
        t,
        answers: [
          PassResult.fail('network'),
          PassResult.fail('already_redeemed'),
        ],
        wallet: c.$2,
      );
      await withStaff(t);
      await slide(t);
      await slide(t);
      expect(find.text('Redeemed'), findsNothing);
      expect(find.text('This stop is already redeemed.'), findsOneWidget);
    });
  }

  testWidgets('already redeemed on the first slide: no proof', (t) async {
    await open(
      t,
      answers: [PassResult.fail('already_redeemed')],
      wallet: _wallet(redeemedAt: DateTime.now()),
    );
    await withStaff(t);
    await slide(t);
    expect(find.text('Redeemed'), findsNothing);
    expect(find.text('This stop is already redeemed.'), findsOneWidget);
  });

  test('only an explicit ok counts', () {
    final ok = PassApi.parseRedeem({
      'ok': true,
      'redemption_id': 'r',
      'redeemed_at': '2026-12-03T10:00:00Z',
    });
    expect(ok.data, DateTime.utc(2026, 12, 3, 10));
    expect(PassApi.parseRedeem({'error': 'too_many'}).code, 'too_many');
    expect(PassApi.parseRedeem(null).ok, isFalse);
    expect(PassApi.parseRedeem({'ok': false}).code, 'unknown');
  });
}
