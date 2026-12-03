import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/labels.dart';
import '../i18n/i18n.dart';
import '../route/route_api.dart';
import '../route/route_models.dart';
import '../route/route_store.dart';
import '../route/route_widgets.dart';
import '../route/trip_screen.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';
import '../widgets/stop_photo.dart';

/// Walk Mode access: free for everyone until the end of January 2027 (Bangkok
/// time), then part of Pro. The server enforces the same date; the app only
/// decides what to show.
final _walkFreeUntil = DateTime.parse('2027-01-31T23:59:59+07:00');
bool get walkIsFree => DateTime.now().isBefore(_walkFreeUntil);
bool _isPaywall(String? c) =>
    c == 'free_limit' ||
    c == 'pro_required' ||
    c == 'walk_pro_only' ||
    c == 'walk_pro';

enum _Phase { locating, noLocation, loading, ready, error, freeLimit, daily }

String _daypartNow() {
  final h = DateTime.now().hour;
  return h < 11
      ? 'morning'
      : h < 16
      ? 'afternoon'
      : h < 19
      ? 'evening'
      : 'night';
}

/// Walk Mode — "an hour around you". The same engine asked a smaller question
/// (on foot, from here, starting now, about an hour). It keeps its own state
/// instead of writing the route store, so it can be opened in the middle of a
/// Routte without overwriting the day in progress; only "Walk this" makes it
/// the current Routte.
class WalkScreen extends StatefulWidget {
  const WalkScreen({super.key, this.here, this.fromTrip = false});
  final LatLng2? here;
  final bool fromTrip;
  @override
  State<WalkScreen> createState() => _WalkScreenState();
}

class _WalkScreenState extends State<WalkScreen> {
  LatLng2? _here;
  _Phase _phase = _Phase.locating;
  RRoute? _route;
  int _run = 0, _step = 0;

  @override
  void initState() {
    super.initState();
    _here = widget.here;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (_here != null) {
        _generate(_here!);
      } else {
        _locate();
      }
    });
    _stepper();
  }

  Future<void> _stepper() async {
    while (mounted) {
      await Future<void>.delayed(const Duration(milliseconds: 2600));
      if (!mounted) return;
      if (_phase == _Phase.loading) {
        setState(() => _step = math.min(_step + 1, 3));
      } else {
        _step = 0;
      }
    }
  }

  Future<void> _locate() async {
    setState(() => _phase = _Phase.locating);
    final p = await askPosition();
    if (!mounted) return;
    if (p == null) {
      setState(() => _phase = _Phase.noLocation);
      return;
    }
    _here = p;
    _generate(p);
  }

  Future<void> _generate(LatLng2 pos) async {
    final id = ++_run;
    setState(() {
      _phase = _Phase.loading;
      _route = null;
    });
    // Free for everyone until 31 Jan 2027; after that Walk Mode is Pro (the
    // server decides — an unknown tier is let through to it).
    final i18n = I18nScope.of(context);
    RRoute? got;
    try {
      final n = await RouteApi.stream(
        'generate-route',
        body: {
          'stream': true,
          'walk': true,
          'transport': 'walk',
          'lat': pos.lat,
          'lng': pos.lng,
          // The real city, always — never the sample catalogue.
          'city': 'Chiang Mai, Thailand',
          'stops': 4,
          'startTime':
              '${DateTime.now().hour.toString().padLeft(2, '0')}:${DateTime.now().minute.toString().padLeft(2, '0')}',
          'daypart': _daypartNow(),
          'interests': const <String>[],
          'energy': 3,
          'lang': i18n.lang == 'th' ? 'th' : 'en',
        },
        onChunk: (c) {
          if (id != _run || !mounted) return;
          if (_isPaywall(c['code']?.toString())) {
            setState(() => _phase = _Phase.freeLimit);
            return;
          }
          if (c['code'] == 'daily_limit') {
            setState(() => _phase = _Phase.daily);
            return;
          }
          switch (c['type']) {
            case 'route':
              if (c['route'] is Map) {
                got = RRoute({
                  ...Map<String, dynamic>.from(c['route'] as Map),
                  '_writing': true,
                });
                setState(() {
                  _route = got;
                  _phase = _Phase.ready;
                });
              }
            case 'prose':
              final cur = _route;
              if (cur == null) return;
              final by = <String, Map<String, dynamic>>{
                for (final w in (c['stops'] as List? ?? const []))
                  if (w is Map) '${w['placeId']}': Map<String, dynamic>.from(w),
              };
              setState(
                () => _route = cur.withStops([
                  for (final s in cur.stops)
                    by.containsKey('${s.placeId}')
                        ? s.patch(by['${s.placeId}']!)
                        : s,
                ]),
              );
            case 'done':
              final cur = _route;
              if (cur != null) {
                setState(() => _route = cur.patch({'_writing': false}));
              }
          }
        },
      );
      if (id != _run || !mounted) return;
      if (n == 0 || got == null) {
        setState(
          () => _phase = (_phase == _Phase.freeLimit || _phase == _Phase.daily)
              ? _phase
              : _Phase.error,
        );
        return;
      }
      HapticFeedback.mediumImpact();
    } on RouteApiError catch (e) {
      if (id != _run || !mounted) return;
      setState(
        () => _phase = _isPaywall(e.code)
            ? _Phase.freeLimit
            : e.code == 'daily_limit'
            ? _Phase.daily
            : _Phase.error,
      );
    } catch (_) {
      if (id != _run || !mounted) return;
      setState(() => _phase = _Phase.error);
    }
  }

  int? _walkMins(RStop s, int i) {
    if (i == 0) {
      if (_here == null || s.lat == null || s.lng == null) return null;
      return etaMinutes(
        distanceMeters(_here!, LatLng2(s.lat!, s.lng!)),
        'walk',
      );
    }
    final m = parseDistanceMeters(s.distance);
    return m > 0 ? etaMinutes(m, 'walk') : null;
  }

  void _walkThis() {
    final r = _route;
    if (r == null) return;
    RouteStore.I.setCurrent(r.patch({'transport': 'walk', '_writing': false}));
    Navigator.of(context)
        .pushReplacement(MaterialPageRoute(builder: (_) => const TripScreen()));
  }

  @override
  Widget build(BuildContext context) {
    final th = I18nScope.of(context).lang == 'th';
    final route = _route;
    return Scaffold(
      body: SafeArea(
        child: Stack(
          children: [
            ListView(
              padding: EdgeInsets.fromLTRB(20, 4, 20, route != null ? 110 : 24),
              children: [
                Row(
                  children: [
                    IconButton(
                      onPressed: () => Navigator.of(context).maybePop(),
                      icon: Icon(Icons.arrow_back, color: RT.foreground),
                      tooltip: context.tr('common.back'),
                    ),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Text(
                                th
                                    ? context.tr('walk.title')
                                    : context.tr('walk.title').toUpperCase(),
                                style: rtText(
                                  context,
                                  family: RTFont.mono,
                                  size: 10,
                                  weight: FontWeight.w700,
                                  color: RT.accent,
                                  letterSpacing: 2.4,
                                ),
                              ),
                              const SizedBox(width: 8),
                              _FreeBadge(),
                            ],
                          ),
                          Text(
                            context.tr('walk.heading'),
                            style: rtText(
                              context,
                              family: RTFont.display,
                              size: 20,
                              weight: FontWeight.w700,
                              height: 1.25,
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (_phase == _Phase.ready && _here != null)
                      IconButton(
                        onPressed: () => _generate(_here!),
                        tooltip: context.tr('walk.another'),
                        icon: Icon(
                          Icons.refresh,
                          size: 20,
                          color: RT.mutedForeground,
                        ),
                      ),
                  ],
                ),
                ..._body(context, route),
              ],
            ),
            if (_phase == _Phase.ready && route != null)
              Positioned(
                left: 20,
                right: 20,
                bottom: 14,
                child: widget.fromTrip
                    ? SoftButton(
                        label: context.tr('walk.backToTrip'),
                        onTap: () => Navigator.of(context).maybePop(),
                      )
                    : PrimaryButton(
                        label: context.tr('walk.start'),
                        onTap: _walkThis,
                      ),
              ),
          ],
        ),
      ),
    );
  }

  List<Widget> _body(BuildContext context, RRoute? route) {
    Widget center(List<Widget> kids) => Padding(
      padding: const EdgeInsets.only(top: 56),
      child: Column(children: kids),
    );
    TextStyle head() =>
        rtText(context, size: 14, weight: FontWeight.w600, height: 1.4);
    TextStyle sub() =>
        rtText(context, size: 12, color: RT.mutedForeground, height: 1.45);
    switch (_phase) {
      case _Phase.locating:
      case _Phase.loading:
        return [
          const SizedBox(height: 32),
          Center(
            child: _Radar(stops: const [], here: _here, scanning: true),
          ),
          const SizedBox(height: 22),
          Text(
            _phase == _Phase.locating
                ? context.tr('walk.locating')
                : context.tr('walk.scanStep.$_step'),
            textAlign: TextAlign.center,
            style: head(),
          ),
          const SizedBox(height: 4),
          Text(
            context.tr('walk.lookingSub'),
            textAlign: TextAlign.center,
            style: sub(),
          ),
        ];
      case _Phase.noLocation:
        return [
          center([
            Icon(
              Icons.location_off_outlined,
              size: 36,
              color: RT.mutedForeground,
            ),
            const SizedBox(height: 12),
            Text(
              context.tr('walk.noLocation'),
              textAlign: TextAlign.center,
              style: head(),
            ),
            const SizedBox(height: 4),
            Text(
              context.tr('walk.noLocationSub'),
              textAlign: TextAlign.center,
              style: sub(),
            ),
            const SizedBox(height: 20),
            SoftButton(
              label: context.tr('walk.backHome'),
              onTap: () => Navigator.of(context).maybePop(),
            ),
          ]),
        ];
      case _Phase.error:
        return [
          center([
            Text(
              context.tr('walk.error'),
              textAlign: TextAlign.center,
              style: head(),
            ),
            const SizedBox(height: 16),
            PrimaryButton(
              label: context.tr('walk.retry'),
              onTap: () => _here != null ? _generate(_here!) : _locate(),
            ),
          ]),
        ];
      case _Phase.daily:
        return [
          center([
            Text(
              context.tr('walk.dailyLimit'),
              textAlign: TextAlign.center,
              style: head(),
            ),
            const SizedBox(height: 4),
            Text(
              context.tr('walk.dailyLimitSub'),
              textAlign: TextAlign.center,
              style: sub(),
            ),
            const SizedBox(height: 20),
            SoftButton(
              label: context.tr('walk.backHome'),
              onTap: () => Navigator.of(context).maybePop(),
            ),
          ]),
        ];
      case _Phase.freeLimit:
        return [
          center([
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                gradient: RT.gradientAccent,
                borderRadius: BorderRadius.circular(18),
              ),
              child: Icon(
                Icons.workspace_premium_outlined,
                color: RT.accentForeground,
              ),
            ),
            const SizedBox(height: 16),
            Text(
              walkIsFree
                  ? context.tr('walk.freeLimit')
                  : context.tr('walk.proOnly'),
              textAlign: TextAlign.center,
              style: head(),
            ),
            const SizedBox(height: 4),
            Text(
              walkIsFree
                  ? context.tr('walk.freeLimitSub')
                  : context.tr('walk.proOnlySub'),
              textAlign: TextAlign.center,
              style: sub(),
            ),
          ]),
        ];
      case _Phase.ready:
        final stops = route!.stops;
        var total = 0;
        for (var i = 0; i < stops.length; i++) {
          total += (_walkMins(stops[i], i) ?? 0) + (stops[i].dwellMinutes ?? 0);
        }
        return [
          const SizedBox(height: 16),
          Center(
            child: _Radar(stops: stops, here: _here, scanning: false),
          ),
          const SizedBox(height: 10),
          Text(
            context.tr('walk.summary', {
              'count': stops.length,
              'min': math.max(total, 30),
            }),
            textAlign: TextAlign.center,
            style: sub(),
          ),
          const SizedBox(height: 16),
          for (var i = 0; i < stops.length; i++) ...[
            Padding(
              padding: const EdgeInsets.only(left: 12, top: 6, bottom: 8),
              child: Row(
                children: [
                  Container(width: 1, height: 20, color: RT.border),
                  const SizedBox(width: 8),
                  Icon(Icons.directions_walk, size: 14, color: RT.accent),
                  const SizedBox(width: 6),
                  Text(
                    _walkMins(stops[i], i) != null
                        ? context.tr('walk.minWalk', {
                            'min': _walkMins(stops[i], i),
                          })
                        : context.tr('walk.shortWalk'),
                    style: rtText(
                      context,
                      family: RTFont.mono,
                      size: 11,
                      color: RT.mutedForeground,
                    ),
                  ),
                ],
              ),
            ),
            _WalkStop(stops[i], route.writing),
          ],
        ];
    }
  }
}

class _FreeBadge extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    final free = walkIsFree;
    final c = free ? RT.activity : RT.accent;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(
        color: c.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(99),
        border: Border.all(color: c.withValues(alpha: 0.4)),
      ),
      child: Text(
        free ? context.tr('walk.freeUntilBadge') : context.tr('walk.proBadge'),
        style: rtText(context, size: 9, weight: FontWeight.w700, color: c),
      ),
    );
  }
}

class _WalkStop extends StatelessWidget {
  const _WalkStop(this.s, this.writing);
  final RStop s;
  final bool writing;
  @override
  Widget build(BuildContext context) => GestureDetector(
    onTap: () => navigateTo(lat: s.lat, lng: s.lng, label: s.name),
    child: Container(
      decoration: BoxDecoration(
        color: RT.card,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: RT.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              SizedBox(width: 80, height: 80, child: StopPhoto(s)),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 6,
                        children: [
                          Text(
                            categoryLabel(context, s.category),
                            style: rtText(
                              context,
                              family: RTFont.mono,
                              size: 10,
                              color: RT.mutedForeground,
                            ),
                          ),
                          LiveChips(s),
                        ],
                      ),
                      Text(
                        s.name,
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
                      if (s.dwellMinutes != null)
                        Text(
                          context.tr('walk.stay', {'min': s.dwellMinutes}),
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
              Padding(
                padding: const EdgeInsets.only(right: 12),
                child: Icon(Icons.near_me_outlined, size: 18, color: RT.accent),
              ),
            ],
          ),
          if (s.why != null || writing)
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
              child: WhyLine(why: s.why, writing: writing),
            ),
        ],
      ),
    ),
  );
}

/// A radar of the places around you: rings, you in the middle, each stop as a
/// numbered dot at its real bearing and distance. Scans while the engine works.
class _Radar extends StatefulWidget {
  const _Radar({
    required this.stops,
    required this.here,
    required this.scanning,
  });
  final List<RStop> stops;
  final LatLng2? here;
  final bool scanning;
  @override
  State<_Radar> createState() => _RadarState();
}

class _RadarState extends State<_Radar> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2400),
  )..repeat();
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: widget.scanning
        ? context.tr('walk.radarScanning')
        : context.tr('walk.radarFound', {'count': widget.stops.length}),
    child: SizedBox(
      width: 240,
      height: 240,
      child: AnimatedBuilder(
        animation: _c,
        builder: (_, _) => CustomPaint(
          painter: _RadarPainter(
            t: _c.value,
            stops: widget.stops,
            here: widget.here,
            scanning: widget.scanning,
          ),
        ),
      ),
    ),
  );
}

class _RadarPainter extends CustomPainter {
  _RadarPainter({
    required this.t,
    required this.stops,
    required this.here,
    required this.scanning,
  });
  final double t;
  final List<RStop> stops;
  final LatLng2? here;
  final bool scanning;
  @override
  void paint(Canvas canvas, Size s) {
    final c = s.center(Offset.zero);
    final r = s.width / 2 - 4;
    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = RT.border;
    for (final f in [1.0, 0.66, 0.33]) {
      canvas.drawCircle(c, r * f, ring);
    }
    canvas.drawLine(Offset(c.dx - r, c.dy), Offset(c.dx + r, c.dy), ring);
    canvas.drawLine(Offset(c.dx, c.dy - r), Offset(c.dx, c.dy + r), ring);
    if (scanning) {
      final a = t * 2 * math.pi;
      canvas.drawCircle(
        c,
        r,
        Paint()
          ..shader = SweepGradient(
            startAngle: 0,
            endAngle: math.pi * 2,
            transform: GradientRotation(a - math.pi / 2),
            colors: [
              RT.accent.withValues(alpha: 0),
              RT.accent.withValues(alpha: 0.35),
            ],
            stops: const [0.75, 1],
          ).createShader(Rect.fromCircle(center: c, radius: r)),
      );
    }
    canvas.drawCircle(c, 5, Paint()..color = RT.accent);
    canvas.drawCircle(
      c,
      9 + 4 * t,
      Paint()
        ..style = PaintingStyle.stroke
        ..color = RT.accent.withValues(alpha: 0.4 * (1 - t)),
    );
    if (here == null || stops.isEmpty) return;
    // Scale so the farthest stop sits near the outer ring.
    var far = 200.0;
    final pts = <(int, double, double)>[];
    for (var i = 0; i < stops.length; i++) {
      final s0 = stops[i];
      if (s0.lat == null || s0.lng == null) continue;
      final d = distanceMeters(here!, LatLng2(s0.lat!, s0.lng!));
      final bearing = math.atan2(
        (s0.lng! - here!.lng) * math.cos(here!.lat * math.pi / 180),
        s0.lat! - here!.lat,
      );
      far = math.max(far, d);
      pts.add((i, d, bearing));
    }
    for (final (i, d, b) in pts) {
      final rr = (d / far).clamp(0.12, 1.0) * (r - 14);
      final p = Offset(c.dx + rr * math.sin(b), c.dy - rr * math.cos(b));
      canvas.drawCircle(p, 11, Paint()..color = RT.accent);
      final tp = TextPainter(
        text: TextSpan(
          text: '${i + 1}',
          style: TextStyle(
            color: RT.accentForeground,
            fontWeight: FontWeight.w700,
            fontSize: 12,
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, p - Offset(tp.width / 2, tp.height / 2));
    }
  }

  @override
  bool shouldRepaint(_RadarPainter o) => true;
}
