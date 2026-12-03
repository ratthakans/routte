import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// TH/EN strings. The JSON files are the React app's own (src/i18n/locales),
/// copied in by tool/sync_i18n.sh — one place to edit copy. Keys are dotted
/// ("home.questionA"), variables are {{name}} like i18next.
class I18n extends ChangeNotifier {
  I18n._(this._lang, this._tables);

  static const supported = ['th', 'en'];
  static const _prefKey = 'routte-lang';

  String _lang;
  final Map<String, Map<String, dynamic>> _tables;

  static Future<I18n> load() async {
    final tables = <String, Map<String, dynamic>>{};
    for (final l in supported) {
      final shared = jsonDecode(
        await rootBundle.loadString('assets/i18n/$l.json'),
      ) as Map<String, dynamic>;
      final overlay = jsonDecode(
        await rootBundle.loadString('assets/i18n/overlay_$l.json'),
      ) as Map<String, dynamic>;
      tables[l] = _merge(shared, overlay);
    }
    final prefs = await SharedPreferences.getInstance();
    var lang = prefs.getString(_prefKey);
    lang ??=
        WidgetsBinding.instance.platformDispatcher.locale.languageCode == 'th'
        ? 'th'
        : 'en';
    if (!supported.contains(lang)) lang = 'en';
    return I18n._(lang, tables);
  }

  /// Flutter-only strings (assets/i18n/overlay_*.json) win over the shared file.
  static Map<String, dynamic> _merge(
    Map<String, dynamic> a,
    Map<String, dynamic> b,
  ) {
    final out = Map<String, dynamic>.from(a);
    b.forEach((k, v) {
      final cur = out[k];
      out[k] = (cur is Map<String, dynamic> && v is Map<String, dynamic>)
          ? _merge(cur, v)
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

  /// A JSON array of strings ("generating.phases"); falls back to English.
  List<String> list(String key) {
    var v = _lookup(_lang, key);
    v ??= _lookup('en', key);
    return v is List ? v.map((e) => '$e').toList() : const [];
  }

  /// Translate [key]; falls back to English, then to the key itself.
  String t(String key, [Map<String, Object?> vars = const {}]) {
    // i18next plurals: key_one / key_other chosen by `count`.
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
