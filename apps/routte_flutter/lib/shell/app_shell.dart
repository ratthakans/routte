import 'package:material_ui/material_ui.dart';

import '../home/home_screen.dart';

/// The signed-in app is one screen: Home (the pass first). The Explore and
/// Passport tabs are not shown while the product review decides whether they
/// stay (docs/product-review-2026-12-03.md — sample catalogue, tiers, perks,
/// scan-to-pay). Their code is kept in lib/explore and lib/passport.
class AppShell extends StatelessWidget {
  const AppShell({super.key});

  @override
  Widget build(BuildContext context) => const HomeScreen();
}
