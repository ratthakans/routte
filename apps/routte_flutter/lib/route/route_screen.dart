import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/labels.dart';
import '../i18n/i18n.dart';
import '../passport/passport_qr.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../walk/walk_screen.dart';
import '../widgets/common.dart';
import '../widgets/stop_photo.dart';
import 'generating_screen.dart';
import 'route_api.dart';
import 'route_map_screen.dart';
import 'route_models.dart';
import 'route_store.dart';
import 'route_widgets.dart';
import 'start_sheet.dart';
import 'stop_sheet.dart';
import 'trip_screen.dart';

const _daypartStart = {
  'morning': '08:00',
  'afternoon': '13:00',
  'evening': '17:00',
  'night': '20:00',
};

/// The Routte: a hero with the day's name, the opening line, and the path as
/// stops you can drag into a new order or remove (distances recompute). The
/// writing arrives after the route does — the screen holds its space with a
/// shimmer rather than shoving the page around when it lands.
class RouteScreen extends StatefulWidget {
  const RouteScreen({super.key});
  @override
  State<RouteScreen> createState() => _RouteScreenState();
}

class _RouteScreenState extends State<RouteScreen> {
  final _store = RouteStore.I;
  bool _recomputing = false;
  // Every edit fires a recompute and the answers do not come back in order;
  // only the newest may touch the route.
  int _seq = 0;

  @override
  void initState() {
    super.initState();
    _store.addListener(_onStore);
  }

  @override
  void dispose() {
    _store.removeListener(_onStore);
    super.dispose();
  }

  void _onStore() {
    if (mounted) setState(() {});
  }

  Future<void> _recompute(List<RStop> stops) async {
    final route = _store.current;
    if (route == null || route.center == null) return;
    final seq = ++_seq;
    setState(() => _recomputing = true);
    try {
      final data = await RouteApi.invoke('recompute-route', {
        'center': route.center,
        'stops': stops.map((s) => s.j).toList(),
        'transport': route.transport ?? 'walk',
        'startTime': _daypartStart[route.daypart ?? 'morning'] ?? '08:00',
      }, timeout: const Duration(seconds: 20));
      if (seq != _seq || !mounted) return;
      // Folded into the route as it is now: the writing streams in while this
      // call is out, and the echo predates any prose that has landed since.
      final live = _store.current;
      if (live == null) return;
      final answer = (data['stops'] as List? ?? const []);
      final merged = <RStop>[];
      for (var i = 0; i < answer.length && i < stops.length; i++) {
        final a = Map<String, dynamic>.from(answer[i] as Map);
        final base = live.stops.firstWhere(
          (x) => x.id == stops[i].id,
          orElse: () => stops[i],
        );
        merged.add(
          base.patch({
            'time': a['time'],
            'distance': a['distance'],
            'dwellMinutes': a['dwellMinutes'],
          }),
        );
      }
      _store.setCurrent(
        live.withStops(merged).patch({'totalDistance': data['totalDistance']}),
      );
    } catch (_) {
      if (seq != _seq || !mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(context.tr('route.recomputeFailed')),
          action: SnackBarAction(
            label: context.tr('common.retry'),
            onPressed: () => _recompute(stops),
          ),
        ),
      );
    } finally {
      if (seq == _seq && mounted) setState(() => _recomputing = false);
    }
  }

  void _remove(RStop stop) {
    final route = _store.current;
    if (route == null) return;
    if (route.stops.length <= 2) {
      _toast(context.tr('route.needTwoStops'));
      return;
    }
    final before = route;
    final stops = route.stops.where((s) => s.id != stop.id).toList();
    _store.setCurrent(route.withStops(stops));
    HapticFeedback.lightImpact();
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(context.tr('route.stopRemoved')),
          action: SnackBarAction(
            label: context.tr('common.undo'),
            onPressed: () {
              _store.setCurrent(before);
              _recompute(before.stops);
            },
          ),
        ),
      );
    _recompute(stops);
  }

  void _reorder(int from, int to) {
    final route = _store.current;
    if (route == null) return;
    final stops = [...route.stops];
    stops.insert(to, stops.removeAt(from));
    _store.setCurrent(route.withStops(stops));
    HapticFeedback.lightImpact();
    _recompute(stops);
  }

  void _toast(String m) => ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(m)));

  void _regenerate(RRoute r) {
    HapticFeedback.lightImpact();
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(
        builder: (_) => GeneratingScreen(
          request: GenRequest(
            city: r.city.isEmpty ? 'Chiang Mai, Thailand' : r.city,
            transport: r.transport ?? 'walk',
            daypart: r.daypart ?? 'morning',
          ),
        ),
      ),
    );
  }

  void _start(RRoute r) {
    showStartSheet(
      context,
      current: r.transport,
      onMode: (mode) {
        final route = r.patch({'transport': mode});
        _store.setCurrent(route);
        Navigator.of(context)
            .push(MaterialPageRoute(builder: (_) => const TripScreen()));
      },
      onWalkMode: () =>
          Navigator.of(context)
              .push(MaterialPageRoute(builder: (_) => const WalkScreen())),
    );
  }

  @override
  Widget build(BuildContext context) {
    final route = _store.current;
    if (route == null) {
      // Cold open with nothing in hand: back to Home, painting nothing.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) Navigator.of(context).maybePop();
      });
      return Scaffold(body: Container());
    }
    final stops = route.stops;
    final hero = stops.where((s) => s.isHero).firstOrNull ?? stops.first;
    final saved = _store.isSaved(route);
    final writing = route.writing;
    final th = I18nScope.of(context).lang == 'th';
    return Scaffold(
      body: Stack(
        children: [
          CustomScrollView(
            slivers: [
              SliverToBoxAdapter(
                child: SafeArea(
                  bottom: false,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(12, 4, 12, 0),
                    child: Row(
                      children: [
                        _Icon(
                          Icons.chevron_left,
                          context.tr('common.back'),
                          () => Navigator.of(context).maybePop(),
                          size: 26,
                        ),
                        Expanded(
                          child: Center(
                            child: Text(
                              'ROUTTE',
                              style: rtText(
                                context,
                                family: RTFont.logo,
                                size: 18,
                                weight: FontWeight.w700,
                                latinOnly: true,
                              ),
                            ),
                          ),
                        ),
                        _Icon(
                          Icons.qr_code_2,
                          context.tr('nav.qr'),
                          () => showPassportQr(context),
                          color: RT.accent,
                        ),
                        _Icon(
                          Icons.map_outlined,
                          context.tr('routeMap.path'),
                          () => Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => const RouteMapScreen(),
                            ),
                          ),
                        ),
                        PopupMenuButton<String>(
                          tooltip: context.tr('route.more'),
                          color: RT.surface2,
                          icon: Icon(
                            Icons.more_horiz,
                            size: 20,
                            color: RT.mutedForeground,
                          ),
                          onSelected: (v) {
                            if (v == 'save' && !saved && !writing) {
                              HapticFeedback.lightImpact();
                              _store.save(route);
                              _toast(context.tr('route.savedForLater'));
                            } else if (v == 'again') {
                              _regenerate(route);
                            }
                          },
                          itemBuilder: (ctx) => [
                            PopupMenuItem(
                              value: 'save',
                              enabled: !saved && !writing,
                              child: _MenuRow(
                                Icons.bookmark_border,
                                saved
                                    ? context.tr('route.savedAlready')
                                    : context.tr('route.saveForLater'),
                              ),
                            ),
                            PopupMenuItem(
                              value: 'again',
                              child: _MenuRow(
                                Icons.refresh,
                                context.tr('route.regenerate'),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              SliverToBoxAdapter(child: _hero(context, route, hero, th)),
              if (route.openingLine != null ||
                  (route.persona != null && !th) ||
                  writing)
                SliverToBoxAdapter(child: _band(context, route, th, writing)),
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 20, 20, 8),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        th
                            ? context.tr('route.thePath')
                            : context.tr('route.thePath').toUpperCase(),
                        style: rtText(
                          context,
                          family: RTFont.mono,
                          size: 10,
                          weight: FontWeight.w700,
                          color: RT.mutedForeground,
                          letterSpacing: 2.4,
                        ),
                      ),
                      if (_recomputing)
                        SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: RT.mutedForeground,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                sliver: SliverReorderableList(
                  itemCount: stops.length,
                  onReorderItem: _reorder,
                  proxyDecorator: (child, _, _) =>
                      Material(color: Colors.transparent, child: child),
                  itemBuilder: (ctx, i) {
                    final s = stops[i];
                    return _StopRow(
                      key: ValueKey(s.id),
                      index: i,
                      stop: s,
                      total: stops.length,
                      writing: writing,
                      isLast: i == stops.length - 1,
                      onOpen: () => showStopSheet(
                        context,
                        s,
                        onRemove: stops.length > 2 ? () => _remove(s) : null,
                      ),
                      onRemove: () => _remove(s),
                    );
                  },
                ),
              ),
              if (route.closingLine != null)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(24, 20, 24, 0),
                    child: Text(
                      '“${route.closingLine}”',
                      textAlign: TextAlign.center,
                      style: rtText(
                        context,
                        family: RTFont.serif,
                        size: 14,
                        style: FontStyle.italic,
                        height: 1.45,
                        color: RT.mutedForeground,
                      ),
                    ),
                  ),
                ),
              const SliverToBoxAdapter(child: SizedBox(height: 130)),
            ],
          ),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: Container(
              padding: EdgeInsets.fromLTRB(
                20,
                14,
                20,
                MediaQuery.of(context).padding.bottom + 12,
              ),
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.bottomCenter,
                  end: Alignment.topCenter,
                  colors: [
                    RT.background,
                    RT.background.withValues(alpha: 0.95),
                    RT.background.withValues(alpha: 0),
                  ],
                ),
              ),
              child: PrimaryButton(
                label: context.tr('route.startCta'),
                onTap: () => _start(route),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _hero(BuildContext context, RRoute route, RStop hero, bool th) {
    final h = (MediaQuery.of(context).size.height * 0.38).clamp(220.0, 340.0);
    final nameWords = route.name.split(' ');
    return Container(
      height: h,
      margin: const EdgeInsets.fromLTRB(20, 14, 20, 0),
      decoration: BoxDecoration(borderRadius: BorderRadius.circular(28)),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        fit: StackFit.expand,
        children: [
          StopPhoto(hero),
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.bottomCenter,
                end: Alignment.topCenter,
                colors: [
                  RT.background,
                  RT.background.withValues(alpha: 0.7),
                  RT.background.withValues(alpha: 0.1),
                ],
              ),
            ),
          ),
          Positioned(
            top: 14,
            left: 14,
            child: Glass(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.place, size: 12, color: RT.accent),
                  const SizedBox(width: 5),
                  Text(
                    cityDisplayName(context, route.city) +
                        (route.daypart != null
                            ? ' · ${daypartLabel(context, route.daypart)}'
                            : ''),
                    style: rtText(context, size: 11, weight: FontWeight.w600),
                  ),
                ],
              ),
            ),
          ),
          Positioned(
            left: 20,
            right: 20,
            bottom: 18,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  th
                      ? routeDateLabel(context, route.date)
                      : routeDateLabel(context, route.date).toUpperCase(),
                  style: rtText(
                    context,
                    size: 10,
                    weight: FontWeight.w700,
                    color: RT.accent,
                    letterSpacing: 2.4,
                  ),
                ),
                const SizedBox(height: 6),
                if (route.writing)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 4),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Skeleton(width: 210, height: 26),
                        SizedBox(height: 6),
                        Skeleton(width: 140, height: 22),
                      ],
                    ),
                  )
                else if (RegExp(r'[฀-๿]').hasMatch(route.name)) ...[
                  // Thai needs room above the line for tone marks and vowels;
                  // tight leading cut them off.
                  Text(
                    route.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: rtText(
                      context,
                      family: RTFont.display,
                      size: 26,
                      weight: FontWeight.w700,
                      height: 1.3,
                    ),
                  ),
                  if (route.concept.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        route.concept.split(RegExp(r'[.。]')).first,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: rtText(
                          context,
                          family: RTFont.serif,
                          size: 15,
                          height: 1.4,
                          color: RT.foreground.withValues(alpha: 0.85),
                        ),
                      ),
                    ),
                ] else ...[
                  Text(
                    nameWords.take(3).join(' '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: rtText(
                      context,
                      family: RTFont.display,
                      size: 28,
                      weight: FontWeight.w700,
                      height: 1.1,
                      letterSpacing: -0.5,
                    ),
                  ),
                  Text(
                    nameWords.skip(3).isNotEmpty
                        ? nameWords.skip(3).join(' ')
                        : route.concept.split('.').first,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: rtText(
                      context,
                      family: RTFont.serif,
                      size: 26,
                      style: FontStyle.italic,
                      height: 1.1,
                    ),
                  ),
                ],
                const SizedBox(height: 12),
                DefaultTextStyle(
                  style: rtText(
                    context,
                    family: RTFont.mono,
                    size: 11,
                    color: RT.foreground.withValues(alpha: 0.9),
                  ),
                  child: Wrap(
                    spacing: 12,
                    runSpacing: 4,
                    children: [
                      _stat(
                        Icons.place,
                        '${route.stops.length}',
                        context.tr('common.stops'),
                      ),
                      _stat(Icons.directions_walk, route.totalDistance, null),
                      _stat(
                        Icons.schedule,
                        durationLabel(context, route.totalDwell),
                        null,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _stat(IconData i, String value, String? label) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Icon(i, size: 12, color: RT.accent),
      const SizedBox(width: 4),
      Text(value, style: const TextStyle(fontWeight: FontWeight.w700)),
      if (label != null) Text(' $label'),
    ],
  );

  Widget _band(BuildContext context, RRoute route, bool th, bool writing) =>
      Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 0),
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: RT.surface2,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: RT.border.withValues(alpha: 0.6)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (writing && route.openingLine == null)
                Row(
                  children: [
                    SizedBox(
                      width: 14,
                      height: 14,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: RT.accent,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      context.tr('route.writing'),
                      style: rtText(
                        context,
                        size: 12,
                        color: RT.mutedForeground,
                      ),
                    ),
                  ],
                ),
              if (route.persona != null && !th)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Text(
                    context.tr('route.forThe', {
                      'persona': route.persona,
                    }).toUpperCase(),
                    style: rtText(
                      context,
                      size: 10,
                      weight: FontWeight.w700,
                      color: RT.accent,
                      letterSpacing: 2,
                    ),
                  ),
                ),
              if (route.openingLine != null)
                Text(
                  '“${route.openingLine}”',
                  style: rtText(
                    context,
                    family: RTFont.serif,
                    size: 15,
                    style: FontStyle.italic,
                    height: 1.4,
                    color: RT.foreground.withValues(alpha: 0.9),
                  ),
                ),
            ],
          ),
        ),
      );
}

class _Icon extends StatelessWidget {
  const _Icon(this.icon, this.label, this.onTap, {this.color, this.size = 20});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final Color? color;
  final double size;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: label,
    excludeSemantics: true,
    child: GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: SizedBox(
        width: 44,
        height: 44,
        child: Icon(icon, size: size, color: color ?? RT.mutedForeground),
      ),
    ),
  );
}

class _MenuRow extends StatelessWidget {
  const _MenuRow(this.icon, this.text);
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      Icon(icon, size: 16),
      const SizedBox(width: 10),
      Text(text, style: rtText(context, size: 14)),
    ],
  );
}

class _StopRow extends StatelessWidget {
  const _StopRow({
    super.key,
    required this.index,
    required this.stop,
    required this.total,
    required this.writing,
    required this.isLast,
    required this.onOpen,
    required this.onRemove,
  });
  final int index, total;
  final RStop stop;
  final bool writing, isLast;
  final VoidCallback onOpen, onRemove;

  @override
  Widget build(BuildContext context) {
    final hero = stop.isHero;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                SizedBox(
                  width: 24,
                  child: Column(
                    children: [
                      const SizedBox(height: 12),
                      Container(
                        width: 24,
                        height: 24,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: hero ? RT.accent : RT.surface3,
                          shape: BoxShape.circle,
                          border: hero ? null : Border.all(color: RT.border),
                        ),
                        child: Text(
                          '${index + 1}',
                          style: rtText(
                            context,
                            family: RTFont.mono,
                            size: 10,
                            weight: FontWeight.w700,
                            color: hero
                                ? RT.accentForeground
                                : RT.foreground.withValues(alpha: 0.8),
                          ),
                        ),
                      ),
                      if (!isLast)
                        Expanded(
                          child: Container(
                            width: 1,
                            margin: const EdgeInsets.symmetric(vertical: 6),
                            color: RT.accent.withValues(alpha: 0.3),
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(child: _card(context, hero)),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(left: 36, top: 8),
            child: WhyLine(why: stop.why, writing: writing),
          ),
          if (!isLast)
            Padding(
              padding: const EdgeInsets.only(left: 36, top: 8),
              child: stop.narrativeBridge != null
                  ? Text(
                      '↓ ${stop.narrativeBridge}',
                      style: rtText(
                        context,
                        family: RTFont.serif,
                        size: 12,
                        style: FontStyle.italic,
                        height: 1.4,
                        color: RT.mutedForeground.withValues(alpha: 0.85),
                      ),
                    )
                  : writing
                  ? const Padding(
                      padding: EdgeInsets.only(top: 2),
                      child: Skeleton(width: 170, height: 10),
                    )
                  : const SizedBox.shrink(),
            ),
        ],
      ),
    );
  }

  Widget _card(BuildContext context, bool hero) {
    return Container(
      decoration: BoxDecoration(
        color: RT.card,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: hero ? RT.accent.withValues(alpha: 0.7) : RT.border,
          width: hero ? 1.5 : 1,
        ),
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        children: [
          GestureDetector(
            onTap: onOpen,
            behavior: HitTestBehavior.opaque,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ReorderableDragStartListener(
                  index: index,
                  child: Container(
                    width: 24,
                    color: Colors.transparent,
                    child: Icon(
                      Icons.drag_indicator,
                      size: 16,
                      color: RT.mutedForeground.withValues(alpha: 0.6),
                    ),
                  ),
                ),
                SizedBox(
                  width: 92,
                  height: 96,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      StopPhoto(stop),
                      if (hero)
                        Positioned(
                          top: 4,
                          left: 4,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 6,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: RT.accent,
                              borderRadius: BorderRadius.circular(99),
                            ),
                            child: Text(
                              context.tr('route.signature'),
                              style: rtText(
                                context,
                                size: 9,
                                weight: FontWeight.w700,
                                color: RT.accentForeground,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(12, 10, 28, 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              stop.time,
                              style: rtText(
                                context,
                                size: 10,
                                weight: FontWeight.w700,
                                color: RT.foreground.withValues(alpha: 0.8),
                              ),
                            ),
                            TypeChip(stop),
                            OpenFlags(stop),
                            LiveChips(stop),
                          ],
                        ),
                        const SizedBox(height: 3),
                        if (stop.chapterTitle != null)
                          Text(
                            'Ch.${index + 1} · ${stop.chapterTitle}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: rtText(
                              context,
                              family: RTFont.mono,
                              size: 10,
                              weight: FontWeight.w700,
                              color: RT.accent.withValues(alpha: 0.9),
                              letterSpacing: 1.2,
                            ),
                          )
                        else if (writing)
                          const Skeleton(width: 110, height: 10),
                        Text(
                          stop.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: rtText(
                            context,
                            family: RTFont.display,
                            size: 15,
                            weight: FontWeight.w600,
                            height: 1.3,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          stop.dwellMinutes != null
                              ? '⏱ ~${stop.dwellMinutes} ${context.tr('common.min')}'
                              : categoryLabel(context, stop.category),
                          style: rtText(
                            context,
                            size: 11,
                            color: RT.mutedForeground,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
          if (total > 2)
            Positioned(
              top: 2,
              right: 2,
              child: Semantics(
                button: true,
                label: context.tr('common.remove'),
                excludeSemantics: true,
                child: GestureDetector(
                  onTap: onRemove,
                  behavior: HitTestBehavior.opaque,
                  child: SizedBox(
                    width: 44,
                    height: 44,
                    child: Center(
                      child: Container(
                        width: 26,
                        height: 26,
                        decoration: BoxDecoration(
                          color: RT.background.withValues(alpha: 0.85),
                          shape: BoxShape.circle,
                          border: Border.all(color: RT.border),
                        ),
                        child: Icon(
                          Icons.close,
                          size: 13,
                          color: RT.mutedForeground,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}
