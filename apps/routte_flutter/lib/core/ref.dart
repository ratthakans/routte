import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'site.dart';

/// `?ref=` — the hotel, creator or partner code a traveller arrived with. Same
/// rule as `captureRef()` on the web: **first touch, 30 days**. The first code
/// seen starts the window and later links inside it don't replace it. Codes are
/// lower-case `[a-z0-9-]`, cut at 40. The code rides on what the app shares and
/// on the Buy link, so a purchase is credited to whoever brought the guest.
class PassRef {
  PassRef._();
  static const _key = 'pass.ref';
  static const window = Duration(days: 30);
  static final _ok = RegExp(r'^[a-z0-9-]+$');

  static String? clean(String? raw) {
    var v = raw?.trim().toLowerCase();
    if (v == null) return null;
    if (v.length > 40) v = v.substring(0, 40);
    return _ok.hasMatch(v) ? v : null;
  }

  static Future<void> capture(Uri uri, {DateTime? now}) async {
    final v = clean(uri.queryParameters['ref']);
    if (v == null) return;
    final p = await SharedPreferences.getInstance();
    final at = now ?? DateTime.now();
    if (await _read(p, at) != null) return;
    await p.setString(_key, _encode(v, at));
  }

  /// The code to credit, or null when there is none or its window has passed.
  static Future<String?> current({DateTime? now}) async =>
      _read(await SharedPreferences.getInstance(), now ?? DateTime.now());

  static String _encode(String code, DateTime at) =>
      jsonEncode({'code': code, 'ts': at.millisecondsSinceEpoch});

  static Future<String?> _read(SharedPreferences p, DateTime now) async {
    final stored = p.getString(_key);
    if (stored == null) return null;
    Object? j;
    try {
      j = jsonDecode(stored);
    } catch (_) {
      j = null;
    }
    if (j case {'code': final String code, 'ts': final int ts}) {
      final age = now.millisecondsSinceEpoch - ts;
      return age > window.inMilliseconds ? null : clean(code);
    }
    // Earlier builds stored the bare code: keep it, and start its window now.
    final code = clean(stored);
    if (code != null) await p.setString(_key, _encode(code, now));
    return code;
  }

  /// The public route page, with the ref when there is one.
  static Uri routeUrl(String lang, String slug, String? ref) => Uri.parse(
    '${Site.origin}/$lang/pass/${Uri.encodeComponent(slug)}'
    '${ref == null ? '' : '?ref=${Uri.encodeQueryComponent(ref)}'}',
  );
}
