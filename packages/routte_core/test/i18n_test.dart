import 'package:flutter_test/flutter_test.dart';
import 'package:routte_core/routte_core.dart';

void main() {
  final i18n = I18n('th', {
    'th': {
      'a': {'b': 'สวัสดี {{name}}', 'n_other': '{{count}} รายการ'},
    },
    'en': {
      'a': {
        'b': 'Hello {{name}}',
        'n_one': '1 item',
        'n_other': '{{count}} items',
        'only_en': 'English only',
      },
    },
  });

  test('interpolates, falls back to English, then to the key', () {
    expect(i18n.t('a.b', {'name': 'มาย'}), 'สวัสดี มาย');
    expect(i18n.t('a.only_en'), 'English only');
    expect(i18n.t('a.missing'), 'a.missing');
  });

  test('plurals use the count', () {
    expect(i18n.t('a.n', {'count': 3}), '3 รายการ');
  });

  test('merge lets later sources win without dropping siblings', () {
    final m = I18n.merge(
      {
        'x': {'a': '1', 'b': '2'},
      },
      {
        'x': {'b': '3'},
      },
    );
    expect(m['x'], {'a': '1', 'b': '3'});
  });

  test('list reads string arrays, falls back to English, else empty', () {
    final i18n = I18n('th', {
      'en': {
        'a': ['x', 'y'],
        'b': 'not a list',
      },
      'th': {},
    });
    expect(i18n.list('a'), ['x', 'y']);
    expect(i18n.list('b'), isEmpty);
    expect(i18n.list('missing'), isEmpty);
  });
}
