import 'package:shared_preferences/shared_preferences.dart';

import 'site.dart';

/// `?ref=` — the hotel, creator or partner code a traveller arrived with. Same
/// rule as `passRef()` on the web: remembered, lower-case, `[a-z0-9-]`, 40 max.
/// It rides on what the app shares and on the Buy link, so a friend's purchase
/// is credited to the same partner.
class PassRef {
  PassRef._();
  static const _key = 'pass.ref';
  static final _ok = RegExp(r'^[a-z0-9-]{1,40}$');

  static String? clean(String? raw) {
    final v = raw?.trim().toLowerCase();
    return v != null && _ok.hasMatch(v) ? v : null;
  }

  static Future<void> capture(Uri uri) async {
    final v = clean(uri.queryParameters['ref']);
    if (v == null) return;
    (await SharedPreferences.getInstance()).setString(_key, v);
  }

  static Future<String?> current() async =>
      (await SharedPreferences.getInstance()).getString(_key);

  /// The public route page, with the ref when there is one.
  static Uri routeUrl(String lang, String slug, String? ref) => Uri.parse(
    '${Site.origin}/$lang/pass/${Uri.encodeComponent(slug)}'
    '${ref == null ? '' : '?ref=${Uri.encodeQueryComponent(ref)}'}',
  );
}
