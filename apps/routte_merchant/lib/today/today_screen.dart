import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../core/connectivity.dart';
import '../services.dart';
import '../core/format.dart';
import '../redeem/redeem_screen.dart';
import 'demo_source.dart';
import 'pass_models.dart';
import 'pass_source.dart';
import '../redeem/scan_screen.dart';
import 'today_cache.dart';
import 'today_controller.dart';

/// Today — what to serve, and each redemption as it lands. The guest's live success
/// screen (ticking clock, venue name) is the proof; staff check it and the same
/// redemption arrives here, so nobody has to scan. Keeps the screen awake while open: a counter phone that
/// sleeps misses the moment.
class TodayScreen extends StatefulWidget {
  const TodayScreen({
    super.key,
    required this.poiId,
    required this.venueName,
    required this.source,
    required this.cache,
    required this.monitor,
    this.onOpenSettings,
    this.keepAwake = _wake,
    this.scan = openScanner,
  });

  final String poiId;
  final String venueName;
  final PassSource source;
  final TodayCache cache;
  final OnlineMonitor monitor;
  final VoidCallback? onOpenSettings;

  /// Injected so tests don't need the platform channel.
  final void Function(bool on) keepAwake;

  /// Opens the camera and returns a pass ref; injected for tests.
  final ScanForRef scan;

  static void _wake(bool on) {
    WakelockPlus.toggle(enable: on);
  }

  @override
  State<TodayScreen> createState() => _TodayScreenState();
}

class _TodayScreenState extends State<TodayScreen> with WidgetsBindingObserver {
  late final TodayController _c;
  StreamSubscription<bool>? _net;
  StreamSubscription<void>? _push;
  late final Services _services;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    widget.keepAwake(true);
    _services = ServicesScope.of(context);
    _c = TodayController(
      poiId: widget.poiId,
      source: widget.source,
      cache: widget.cache,
      // One new redemption → one chime, whether realtime, the poll or a push found it.
      onArrival: (_) {
        HapticFeedback.heavyImpact();
        _services.sound.play();
      },
    );
    _services.push.setForegroundSoundSuppressed(true);
    _push = _services.push.received.listen((_) => _c.refresh());
    _net = widget.monitor.changes.listen(_c.setOnline);
    _boot();
  }

  /// Learn whether we're online *before* the first fetch, so opening the app
  /// offline shows the cached copy and the offline strip, not a failed request.
  Future<void> _boot() async {
    bool online;
    try {
      online = await widget.monitor.current();
    } catch (_) {
      online = true;
    }
    if (!mounted) return;
    await _c.setOnline(online);
    if (!mounted) return;
    await _c.start();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      widget.keepAwake(true);
      _c.resume();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _net?.cancel();
    _push?.cancel();
    _services.push.setForegroundSoundSuppressed(false);
    widget.keepAwake(false);
    _c.dispose();
    super.dispose();
  }

  /// The fallback when the guest's screen can't be used.
  void _openRedeem() {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => RedeemScreen(poiId: widget.poiId, source: widget.source, controller: _c, scan: widget.scan),
    ));
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: _c,
      builder: (context, _) => Scaffold(
        body: SafeArea(
          bottom: false,
          child: Column(
            children: [
              if (!_c.online) _OfflineStrip(at: _c.lastUpdated),
              Expanded(child: _body(context)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _body(BuildContext context) {
    final i18n = I18nScope.of(context);
    final lang = i18n.lang;
    final d = _c.data;
    return RefreshIndicator(
      onRefresh: _c.refresh,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          _Header(venue: widget.venueName, onSettings: widget.onOpenSettings),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: Text(
                  context.tr('today.title').toUpperCase(),
                  style: rtText(context, family: RTFont.mono, size: 12, weight: FontWeight.w700, color: RT.mutedForeground, letterSpacing: 2.4),
                ),
              ),
              _LiveBadge(live: _c.live && _c.online),
            ],
          ),
          if (widget.source is DemoPassSource) ...[
            const SizedBox(height: 8),
            _Notice(
              text: context.tr('today.demo'),
              action: () => (widget.source as DemoPassSource).simulateArrival(),
              actionLabel: 'Simulate arrival',
            ),
          ],
          if (_c.refreshFailed && d != null) ...[
            const SizedBox(height: 8),
            _Notice(text: context.tr('today.staleError'), action: _c.refresh, actionLabel: context.tr('shared.retry')),
          ],
          const SizedBox(height: 12),
          if (d == null && _c.loading)
            const Padding(padding: EdgeInsets.only(top: 80), child: Center(child: CircularProgressIndicator()))
          else if (d == null)
            _ErrorBlock(message: context.tr('today.loadError'), onRetry: _c.refresh)
          else if (d.stops.isEmpty)
            _Empty(text: context.tr('today.noStops'))
          else ...[
            for (final s in d.stops) _ServeCard(stop: s, lang: lang),
            const SizedBox(height: 4),
            _Counter(data: d),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: _openRedeem,
              icon: const Icon(Icons.phonelink_erase_outlined),
              label: Text(context.tr('redeem.open')),
              style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52), foregroundColor: RT.foreground, side: BorderSide(color: RT.borderStrong)),
            ),
            const SizedBox(height: 12),
            if (d.redeemedToday.isEmpty)
              _Empty(text: context.tr('today.waiting'))
            else
              for (final r in d.redeemedToday)
                _RedemptionRow(r: r, stop: d.stopById(r.stopId), lang: lang, fresh: _c.freshId == r.id),
            const SizedBox(height: 12),
            Text(
              context.tr('today.proofHint'),
              textAlign: TextAlign.center,
              style: rtText(context, size: 14, color: RT.mutedForeground, height: 1.4),
            ),
          ],
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({required this.venue, this.onSettings});
  final String venue;
  final VoidCallback? onSettings;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('ROUTTE', style: rtText(context, family: RTFont.logo, size: 18, letterSpacing: 3.6, latinOnly: true)),
              const SizedBox(height: 2),
              Text(venue, maxLines: 1, overflow: TextOverflow.ellipsis, style: rtText(context, size: 16, color: RT.mutedForeground)),
            ],
          ),
        ),
        if (onSettings != null)
          SizedBox(
            width: 48,
            height: 48,
            child: IconButton(
              tooltip: context.tr('settings.title'),
              onPressed: onSettings,
              icon: const Icon(Icons.settings_outlined),
              style: IconButton.styleFrom(side: BorderSide(color: RT.border), backgroundColor: RT.surface2),
            ),
          ),
      ],
    );
  }
}

class _LiveBadge extends StatelessWidget {
  const _LiveBadge({required this.live});
  final bool live;

  @override
  Widget build(BuildContext context) {
    final color = live ? const Color(0xFF34D399) : const Color(0xFFFBBF24);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(width: 8, height: 8, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
        const SizedBox(width: 6),
        Text(
          live ? context.tr('today.live') : context.tr('today.reconnecting'),
          style: rtText(context, size: 13, weight: FontWeight.w600, color: color),
        ),
      ],
    );
  }
}

class _ServeCard extends StatelessWidget {
  const _ServeCard({required this.stop, required this.lang});
  final PassStop stop;
  final String lang;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: RT.accent.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: RT.accent.withValues(alpha: 0.4)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '${context.tr('today.serve').toUpperCase()}${stop.timeSlot != null ? ' · ${stop.timeSlot}' : ''}',
            style: rtText(context, family: RTFont.mono, size: 12, weight: FontWeight.w700, color: RT.accent, letterSpacing: 2),
          ),
          const SizedBox(height: 8),
          // Staff read this at arm's length: ≥ 24 px.
          Text(stop.menu(lang), style: rtText(context, family: RTFont.display, size: 26, weight: FontWeight.w700, height: 1.25)),
          const SizedBox(height: 6),
          Text(
            '${stop.routeTitle(lang)} · ${formatBaht(stop.merchantBudgetSatang)}',
            style: rtText(context, size: 14, color: RT.mutedForeground),
          ),
        ],
      ),
    );
  }
}

class _Counter extends StatelessWidget {
  const _Counter({required this.data});
  final PassToday data;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: RT.surface2, borderRadius: BorderRadius.circular(16), border: Border.all(color: RT.border)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.tr('today.counter', {'served': data.redeemedToday.length, 'toCome': data.activePasses}),
            style: rtText(context, family: RTFont.display, size: 20, weight: FontWeight.w700, height: 1.3),
          ),
          const SizedBox(height: 4),
          Text(
            context.tr('today.worth', {'amount': formatBaht(data.todayBudgetSatang)}),
            style: rtText(context, size: 14, color: RT.mutedForeground),
          ),
        ],
      ),
    );
  }
}

class _RedemptionRow extends StatelessWidget {
  const _RedemptionRow({required this.r, required this.stop, required this.lang, required this.fresh});
  final PassRedemption r;
  final PassStop? stop;
  final String lang;
  final bool fresh;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: true,
      child: Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: fresh ? RT.accent.withValues(alpha: 0.10) : RT.surface2,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: fresh ? RT.accent : RT.border),
        ),
        child: Row(
          children: [
            const Icon(Icons.check_circle, color: Color(0xFF34D399), size: 28),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    stop?.menu(lang) ?? context.tr('today.redeemed'),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: rtText(context, size: 16, weight: FontWeight.w700),
                  ),
                  Text(formatBaht(r.merchantBudgetSatang), style: rtText(context, size: 14, color: RT.mutedForeground)),
                ],
              ),
            ),
            Text(formatBangkokTime(r.redeemedAt), style: rtText(context, family: RTFont.mono, size: 20, weight: FontWeight.w500)),
          ],
        ),
      ),
    );
  }
}

class _OfflineStrip extends StatelessWidget {
  const _OfflineStrip({required this.at});
  final DateTime? at;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      constraints: const BoxConstraints(minHeight: 44),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      color: const Color(0x26F59E0B),
      child: Text(
        at == null
            ? context.tr('shared.offline')
            : context.tr('today.offlineSince', {'time': formatBangkokTime(at!)}),
        textAlign: TextAlign.center,
        style: rtText(context, size: 14, weight: FontWeight.w600, color: const Color(0xFFFCD34D)),
      ),
    );
  }
}

class _Notice extends StatelessWidget {
  const _Notice({required this.text, this.action, this.actionLabel});
  final String text;
  final VoidCallback? action;
  final String? actionLabel;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0x1AF59E0B),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0x4DF59E0B)),
      ),
      child: Row(
        children: [
          Expanded(child: Text(text, style: rtText(context, size: 13, color: const Color(0xFFFBBF24)))),
          if (action != null)
            TextButton(
              onPressed: action,
              style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
              child: Text(actionLabel ?? ''),
            ),
        ],
      ),
    );
  }
}

class _Empty extends StatelessWidget {
  const _Empty({required this.text});
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), border: Border.all(color: RT.border)),
      child: Text(text, textAlign: TextAlign.center, style: rtText(context, size: 16, color: RT.mutedForeground)),
    );
  }
}

class _ErrorBlock extends StatelessWidget {
  const _ErrorBlock({required this.message, required this.onRetry});
  final String message;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 60),
      child: Column(
        children: [
          const Icon(Icons.cloud_off, size: 40),
          const SizedBox(height: 12),
          Text(message, textAlign: TextAlign.center, style: rtText(context, size: 16, color: RT.mutedForeground)),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: onRetry,
            style: FilledButton.styleFrom(minimumSize: const Size(120, 48)),
            child: Text(context.tr('shared.retry')),
          ),
        ],
      ),
    );
  }
}
