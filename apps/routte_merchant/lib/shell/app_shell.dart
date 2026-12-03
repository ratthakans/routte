import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import '../core/connectivity.dart';
import '../money/money_screen.dart';
import '../money/money_source.dart';
import '../settings/settings_screen.dart';
import '../today/pass_source.dart';
import '../today/today_cache.dart';
import '../today/today_screen.dart';
import '../venue/venue_repository.dart';

/// Two tabs — Today and Money — plus Settings behind a gear on Today.
class AppShell extends StatefulWidget {
  const AppShell({
    super.key,
    required this.venue,
    required this.venues,
    required this.onPickVenue,
    required this.source,
    required this.money,
    required this.cache,
    required this.monitor,
    required this.onSignOut,
    required this.onDeleteAccount,
  });

  final Venue venue;
  final List<Venue> venues;
  final ValueChanged<Venue> onPickVenue;
  final PassSource source;
  final MoneySource money;
  final TodayCache cache;
  final OnlineMonitor monitor;
  final Future<void> Function() onSignOut;
  final Future<void> Function() onDeleteAccount;

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int _tab = 0;

  void _openSettings() {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => SettingsScreen(
        venue: widget.venue,
        venues: widget.venues,
        onPickVenue: widget.onPickVenue,
        onSignOut: widget.onSignOut,
        onDeleteAccount: widget.onDeleteAccount,
      ),
    ));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      // Today is only built while selected, so its wake lock and realtime
      // channel are released when staff are on another tab.
      body: _tab == 0
          ? TodayScreen(
              poiId: widget.venue.id,
              venueName: widget.venue.name,
              source: widget.source,
              cache: widget.cache,
              monitor: widget.monitor,
              onOpenSettings: _openSettings,
            )
          : MoneyScreen(poiId: widget.venue.id, venueName: widget.venue.name, source: widget.money, onOpenSettings: _openSettings),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (i) => setState(() => _tab = i),
        backgroundColor: RT.surface1,
        indicatorColor: RT.accent,
        height: 72,
        destinations: [
          NavigationDestination(
            icon: const Icon(Icons.today_outlined),
            selectedIcon: Icon(Icons.today, color: RT.accentForeground),
            label: context.tr('tabs.today'),
          ),
          NavigationDestination(
            icon: const Icon(Icons.payments_outlined),
            selectedIcon: Icon(Icons.payments, color: RT.accentForeground),
            label: context.tr('tabs.money'),
          ),
        ],
      ),
    );
  }
}
