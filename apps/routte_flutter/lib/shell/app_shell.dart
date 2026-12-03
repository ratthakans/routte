import 'package:material_ui/material_ui.dart';

import '../explore/explore_screen.dart';
import '../home/home_screen.dart';
import '../i18n/i18n.dart';
import '../passport/passport_screen.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';

/// Three tabs, as on the web: make a Routte, see what's around, and you (the
/// Passport, which opens on the QR you show on arrival).
class AppShell extends StatefulWidget {
  const AppShell({super.key});
  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int _i = 0;
  // Built on first visit, then kept alive (Explore keeps its search and picks).
  final _built = <int>{0};

  @override
  Widget build(BuildContext context) {
    const tabs = [
      ('nav.routte', Icons.home_outlined, Icons.home),
      ('nav.explore', Icons.explore_outlined, Icons.explore),
      ('nav.you', Icons.person_outline, Icons.person_outline),
    ];
    final pages = <Widget>[
      const HomeScreen(),
      if (_built.contains(1)) const ExploreScreen() else const SizedBox(),
      if (_built.contains(2)) const PassportScreen() else const SizedBox(),
    ];
    return Scaffold(
      extendBody: true,
      body: IndexedStack(index: _i, children: pages),
      bottomNavigationBar: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(40, 0, 40, 8),
          child: Glass(
            radius: 30,
            child: SizedBox(
              height: 64,
              child: Row(
                children: [
                  for (var k = 0; k < tabs.length; k++)
                    Expanded(
                      child: Semantics(
                        button: true,
                        selected: _i == k,
                        label: context.tr(tabs[k].$1),
                        excludeSemantics: true,
                        child: GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: () => setState(() {
                            _i = k;
                            _built.add(k);
                          }),
                          child: Center(
                            child: AnimatedContainer(
                              duration: const Duration(milliseconds: 200),
                              height: 48,
                              width: 104,
                              margin: const EdgeInsets.symmetric(horizontal: 3),
                              decoration: BoxDecoration(
                                gradient: _i == k ? RT.gradientAccent : null,
                                borderRadius: BorderRadius.circular(18),
                              ),
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    _i == k ? tabs[k].$3 : tabs[k].$2,
                                    size: 20,
                                    color: _i == k
                                        ? RT.accentForeground
                                        : RT.mutedForeground,
                                  ),
                                  const SizedBox(height: 0),
                                  Text(
                                    context.tr(tabs[k].$1),
                                    style: rtText(
                                      context,
                                      size: 10,
                                      weight: FontWeight.w600,
                                      color: _i == k
                                          ? RT.accentForeground
                                          : RT.mutedForeground,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
