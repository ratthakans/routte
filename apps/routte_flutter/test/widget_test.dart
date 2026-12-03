import 'package:flutter_test/flutter_test.dart';
import 'package:routte_flutter/core/strings.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  SharedPreferences.setMockInitialValues({});

  test('shared strings load in both languages and interpolate', () async {
    final i18n = await loadStrings();
    await i18n.setLang('en');
    expect(i18n.t('home.questionB'), 'to spend your time?');
    expect(
      i18n.t('home.makeSub', {'count': 4, 'city': 'Bangkok'}),
      '4 stops around Bangkok',
    );
    await i18n.setLang('th');
    expect(i18n.t('home.questionB'), 'แบบไหน?');
    expect(i18n.t('no.such.key'), 'no.such.key');
  });
}
