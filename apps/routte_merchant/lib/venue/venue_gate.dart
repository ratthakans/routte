import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/connectivity.dart';
import '../money/money_source.dart';
import '../shell/app_shell.dart';
import '../today/pass_source.dart';
import '../today/today_cache.dart';
import 'venue_repository.dart';

/// Resolves the signed-in account's venue before showing the app: loading,
/// "not linked yet" (with a way out), and a retryable error — never a blank screen.
class VenueGate extends StatefulWidget {
  const VenueGate({
    super.key,
    required this.venues,
    required this.source,
    required this.money,
    required this.cache,
    required this.monitor,
    required this.onSignOut,
    required this.onDeleteAccount,
  });

  final VenueRepository venues;
  final PassSource source;
  final MoneySource money;
  final TodayCache cache;
  final OnlineMonitor monitor;
  final Future<void> Function() onSignOut;
  final Future<void> Function() onDeleteAccount;

  @override
  State<VenueGate> createState() => _VenueGateState();
}

class _VenueGateState extends State<VenueGate> {
  static const _prefKey = 'merchant-venue';
  List<Venue>? _venues;
  Venue? _venue;
  bool _failed = false;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _failed = false; });
    try {
      final vs = await widget.venues.myVenues();
      String? saved;
      try { saved = (await SharedPreferences.getInstance()).getString(_prefKey); } catch (_) {/* ignore */}
      if (!mounted) return;
      setState(() {
        _venues = vs;
        _venue = vs.isEmpty ? null : vs.firstWhere((v) => v.id == saved, orElse: () => vs.first);
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() { _failed = true; _loading = false; });
    }
  }

  Future<void> _pick(Venue v) async {
    setState(() => _venue = v);
    try { await (await SharedPreferences.getInstance()).setString(_prefKey, v.id); } catch (_) {/* ignore */}
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    if (_failed) {
      return _Centered(
        icon: Icons.cloud_off,
        title: context.tr('venue.loadError'),
        primary: (context.tr('shared.retry'), _load),
        secondary: (context.tr('venue.signOut'), widget.onSignOut),
      );
    }
    final v = _venue;
    if (v == null) {
      return _Centered(
        icon: Icons.storefront_outlined,
        title: context.tr('venue.noneTitle'),
        body: context.tr('venue.noneBody'),
        primary: (context.tr('venue.refresh'), _load),
        secondary: (context.tr('venue.signOut'), widget.onSignOut),
      );
    }
    return AppShell(
      key: ValueKey(v.id),
      venue: v,
      venues: _venues ?? const [],
      onPickVenue: _pick,
      source: widget.source,
      money: widget.money,
      cache: widget.cache,
      monitor: widget.monitor,
      onSignOut: widget.onSignOut,
      onDeleteAccount: widget.onDeleteAccount,
    );
  }
}

class _Centered extends StatelessWidget {
  const _Centered({required this.icon, required this.title, this.body, required this.primary, required this.secondary});
  final IconData icon;
  final String title;
  final String? body;
  final (String, Future<void> Function()) primary;
  final (String, Future<void> Function()) secondary;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 32),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, size: 44, color: RT.mutedForeground),
              const SizedBox(height: 16),
              Text(title, textAlign: TextAlign.center, style: rtText(context, family: RTFont.display, size: 20, weight: FontWeight.w700)),
              if (body != null) ...[
                const SizedBox(height: 8),
                Text(body!, textAlign: TextAlign.center, style: rtText(context, size: 15, color: RT.mutedForeground, height: 1.4)),
              ],
              const SizedBox(height: 24),
              FilledButton(onPressed: primary.$2, style: FilledButton.styleFrom(minimumSize: const Size(200, 52)), child: Text(primary.$1)),
              const SizedBox(height: 8),
              TextButton(onPressed: secondary.$2, style: TextButton.styleFrom(minimumSize: const Size(200, 48)), child: Text(secondary.$1)),
            ],
          ),
        ),
      ),
    );
  }
}
