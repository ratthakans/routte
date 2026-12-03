import 'package:url_launcher/url_launcher.dart';

/// Where the app points to the web. One place, so a changed domain or support
/// address is one edit.
class Site {
  Site._();
  static const origin = 'https://routte.to';

  /// Pending the owner's final say on the address.
  static const support = 'hello@routte.to';

  /// The Phuket Old Town Vibes pass, on the web sales page (buying in the app
  /// itself is a later decision — see docs/product-review-2026-12-03.md).
  static const passSlug = 'phuket-old-town-slow';
  static Uri passSales(String? ref) =>
      Uri.parse('$origin/pass/$passSlug${ref == null ? '' : '?ref=$ref'}');
  static Uri get terms => Uri.parse('$origin/terms');
  static Uri get privacy => Uri.parse('$origin/privacy');

  static Future<void> open(Uri u) =>
      launchUrl(u, mode: LaunchMode.externalApplication);

  static Future<void> mailSupport([String? subject]) => launchUrl(
    Uri(
      scheme: 'mailto',
      path: support,
      queryParameters: subject == null ? null : {'subject': subject},
    ),
  );
}
