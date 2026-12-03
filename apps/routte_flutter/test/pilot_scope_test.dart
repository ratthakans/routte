import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';
import 'package:routte_flutter/core/strings.dart';
import 'package:routte_flutter/home/home_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  Future<void> pumpHome(WidgetTester tester, {bool? aiProduct}) async {
    SharedPreferences.setMockInitialValues({'routte-lang': 'en'});
    tester.view.physicalSize = const Size(1206, 6000);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final i18n = (await tester.runAsync(loadStrings))!;
    await tester.pumpWidget(
      I18nScope(
        i18n: i18n,
        child: MaterialApp(
          theme: buildTheme(),
          home: aiProduct == null
              ? const HomeScreen()
              : HomeScreen(aiProduct: aiProduct),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('pilot Home is the pass only', (tester) async {
    await pumpHome(tester);
    expect(find.text('Buy the pass'), findsOneWidget);
    expect(find.text('Find the pass you bought'), findsOneWidget);
    expect(find.byIcon(Icons.person_outline), findsOneWidget);
    expect(find.text('Walk'), findsNothing);
    expect(find.text('Make my Routte'), findsNothing);
    expect(find.byType(TextField), findsNothing);
  });

  testWidgets('the flag brings the cut entry points back', (tester) async {
    await pumpHome(tester, aiProduct: true);
    expect(find.text('Make my Routte'), findsOneWidget);
    expect(find.text('Walk'), findsWidgets);
    expect(find.byType(TextField), findsOneWidget);
  });
}
