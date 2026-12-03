import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// TH/EN strings. Keys are dotted ("today.title"), variables are `{{name}}`
/// like i18next, plurals use `key_one` / `key_other` with a `count` variable.
class I18n extends ChangeNotifier {
  I18n(this._lang, this._tables);

  static const supported = ['th', 'en'];
  static const _prefKey = 'routte-lang';

  /// The shared strings every app gets (`shared.*`).
  static const coreSource = 'packages/routte_core/assets/i18n/{lang}.json';

  String _lang;
  final Map<String, Map<String, dynamic>> _tables;

  /// [sources] are asset path templates containing `{lang}`; later ones win.
  /// [initialLang] skips the stored/device choice (tests).
  static Future<I18n> load({
    List<String> sources = const [coreSource],
    String? initialLang,
    AssetBundle? bundle,
  }) async {
    final b = bundle ?? rootBundle;
    final tables = <String, Map<String, dynamic>>{};
    for (final l in supported) {
      var merged = <String, dynamic>{};
      for (final s in sources) {
        final raw = await b.loadString(s.replaceAll('{lang}', l));
        merged = merge(merged, jsonDecode(raw) as Map<String, dynamic>);
      }
      tables[l] = merged;
    }
    var lang = initialLang;
    if (lang == null) {
      final prefs = await SharedPreferences.getInstance();
      lang = prefs.getString(_prefKey);
      lang ??=
          WidgetsBinding.instance.platformDispatcher.locale.languageCode == 'th'
          ? 'th'
          : 'en';
    }
    if (!supported.contains(lang)) lang = 'en';
    return I18n(lang, tables);
  }

  static Map<String, dynamic> merge(
    Map<String, dynamic> a,
    Map<String, dynamic> b,
  ) {
    final out = Map<String, dynamic>.from(a);
    b.forEach((k, v) {
      final cur = out[k];
      out[k] = (cur is Map<String, dynamic> && v is Map<String, dynamic>)
          ? merge(cur, v)
          : v;
    });
    return out;
  }

  String get lang => _lang;
  Locale get locale => Locale(_lang);

  Future<void> setLang(String l) async {
    if (l == _lang || !supported.contains(l)) return;
    _lang = l;
    notifyListeners();
    (await SharedPreferences.getInstance()).setString(_prefKey, l);
  }

  dynamic _lookup(String lang, String key) {
    dynamic cur = _tables[lang];
    for (final part in key.split('.')) {
      if (cur is Map && cur.containsKey(part)) {
        cur = cur[part];
      } else {
        return null;
      }
    }
    return cur;
  }

  /// A JSON array of strings ("generating.phases"); falls back to English,
  /// then to an empty list.
  List<String> list(String key) {
    var v = _lookup(_lang, key);
    v ??= _lookup('en', key);
    return v is List ? v.map((e) => '$e').toList() : const [];
  }

  /// Translate [key]; falls back to English, then to the key itself.
  String t(String key, [Map<String, Object?> vars = const {}]) {
    var v = _lookup(_lang, key);
    v ??= _lookup('en', key);
    final n = vars['count'];
    if (v == null && n is num) {
      final suffix = n == 1 ? '_one' : '_other';
      v = _lookup(_lang, '$key$suffix') ?? _lookup('en', '$key$suffix');
    }
    if (v is! String) return key;
    return v.replaceAllMapped(
      RegExp(r'\{\{\s*(\w+)\s*\}\}'),
      (m) => '${vars[m[1]] ?? ''}',
    );
  }
}

/// Makes [I18n] available down the tree and rebuilds on language change.
class I18nScope extends InheritedNotifier<I18n> {
  const I18nScope({super.key, required I18n i18n, required super.child})
    : super(notifier: i18n);
  static I18n of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<I18nScope>()!.notifier!;
}

extension I18nContext on BuildContext {
  List<String> trList(String key) => I18nScope.of(this).list(key);
  String tr(String key, [Map<String, Object?> vars = const {}]) =>
      I18nScope.of(this).t(key, vars);
}
