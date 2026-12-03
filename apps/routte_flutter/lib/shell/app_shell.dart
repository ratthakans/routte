import 'package:material_ui/material_ui.dart';

import '../core/push.dart';
import '../home/home_screen.dart';

/// The signed-in app is one screen: Home (the pass first). The Explore and
/// Passport tabs are not shown while the product review decides whether they
/// stay (docs/product-review-2026-12-03.md — sample catalogue, tiers, perks,
/// scan-to-pay). Their code is kept in lib/explore and lib/passport.
class AppShell extends StatefulWidget {
  const AppShell({super.key});
  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    Push.refresh();
  }

  /// Notifications are turned on in Settings, outside the app; try again on return.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) Push.refresh();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => const HomeScreen();
}
