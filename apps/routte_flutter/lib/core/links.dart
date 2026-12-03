import 'dart:async';

import 'package:app_links/app_links.dart';
import 'package:material_ui/material_ui.dart';

import '../pass/wallet_screen.dart';
import 'ref.dart';

/// One navigator for the whole app, so a link can open a screen from anywhere.
final navigatorKey = GlobalKey<NavigatorState>();

/// Pulls the wallet token out of a link, or null if it is not a wallet link.
///
/// Universal Links:   `https://routte.to/pass/w/TOKEN`   (also /th/… and /en/…)
/// Custom scheme:     `to.routte.app://pass/w/TOKEN`     (testing, and the fallback)
String? walletTokenFromUri(Uri uri) {
  final segs = <String>[
    if (uri.scheme != 'http' && uri.scheme != 'https' && uri.host.isNotEmpty)
      uri.host,
    ...uri.pathSegments,
  ].where((s) => s.isNotEmpty).toList();
  if (segs.isNotEmpty && (segs.first == 'th' || segs.first == 'en')) {
    segs.removeAt(0);
  }
  if (segs.length >= 3 && segs[0] == 'pass' && segs[1] == 'w') return segs[2];
  return null;
}

void openWallet(String token) {
  navigatorKey.currentState?.push(
    MaterialPageRoute<void>(builder: (_) => WalletScreen(token: token)),
  );
}

/// Starts listening for links (cold start and while running).
class LinkHandler {
  LinkHandler._();
  static StreamSubscription<Uri>? _sub;

  static Future<void> start() async {
    final links = AppLinks();
    void handle(Uri uri) {
      PassRef.capture(uri);
      final token = walletTokenFromUri(uri);
      if (token != null) openWallet(token);
    }

    try {
      final initial = await links.getInitialLink();
      if (initial != null) {
        // Wait one frame so the navigator exists.
        WidgetsBinding.instance.addPostFrameCallback((_) => handle(initial));
      }
    } catch (_) {
      /* no initial link */
    }
    _sub ??= links.uriLinkStream.listen(handle, onError: (_) {});
  }
}
