import 'dart:math' as math;
import 'dart:ui' show PathMetric;

import 'package:material_ui/material_ui.dart';

import '../core/labels.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/stop_photo.dart';
import 'route_models.dart';
import 'route_store.dart';
import 'route_street_map_screen.dart';
import 'route_widgets.dart';
import 'stop_sheet.dart';

/// The v1.0 map page: a topographic canvas, the day drawn as a dashed line
/// with numbered pins, then the path. Same look as the App Store release.
///
/// One change from v1.0, kept on purpose: v1.0 scattered the pins on a sine
/// curve whatever the stops' coordinates were. Here each pin sits at its stop's
/// real position relative to the others (the canvas is a schematic, not a
/// street map), so the shape of the day is true. "Street map" opens the real
/// OpenStreetMap view.
class RouteMapScreen extends StatefulWidget {
  const RouteMapScreen({super.key});
  @override
  State<RouteMapScreen> createState() => _RouteMapScreenState();
}

class _RouteMapScreenState extends State<RouteMapScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2600),
  )..forward();
  final _scroll = ScrollController();

  @override
  void dispose() {
    _c.dispose();
    _scroll.dispose();
    super.dispose();
  }

  /// Pin positions as fractions of the canvas (left, top).
  List<Offset> _positions(List<RStop> stops) {
    final n = stops.length;
    final withGeo = stops.every((s) => s.lat != null && s.lng != null);
    if (withGeo && n > 1) {
      final lats = [for (final s in stops) s.lat!];
      final lngs = [for (final s in stops) s.lng!];
      final minLat = lats.reduce(math.min), maxLat = lats.reduce(math.max);
      final minLng = lngs.reduce(math.min), maxLng = lngs.reduce(math.max);
      final dLat = math.max(maxLat - minLat, 1e-5);
      final dLng = math.max(maxLng - minLng, 1e-5);
      // Keep the true aspect (a degree of longitude is shorter than latitude).
      final midLat = (minLat + maxLat) / 2 * math.pi / 180;
      final w = dLng * math.cos(midLat), h = dLat;
      final k = math.max(w, h);
      final ox = (1 - w / k) / 2, oy = (1 - h / k) / 2;
      return [
        for (final s in stops)
          Offset(
            0.14 + 0.72 * (ox + (s.lng! - minLng) * math.cos(midLat) / k),
            0.16 + 0.60 * (oy + (maxLat - s.lat!) / k),
          ),
      ];
    }
    // No coordinates: v1.0's own placement.
    return [
      for (var i = 0; i < n; i++)
        Offset(
          (28 + math.sin(i * 1.6) * 22) / 100,
          (14 + (i / (n - 1 == 0 ? 1 : n - 1)) * 68) / 100,
        ),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final route = RouteStore.I.current;
    if (route == null) return const Scaffold();
    final stops = route.stops;
    final th = I18nScope.of(context).lang == 'th';
    final pos = _positions(stops);
    var eyebrow = cityDisplayName(context, route.city);
    if (route.daypart != null) {
      eyebrow += ' · ${daypartLabel(context, route.daypart)}';
    }
    final canvasH = math.min(MediaQuery.of(context).size.height * 0.52, 460.0);

    return Scaffold(
      body: Column(
        children: [
          // Sticky header — back, wordmark, street map.
          Container(
            decoration: BoxDecoration(
              color: RT.background.withValues(alpha: 0.7),
              border: Border(
                bottom: BorderSide(color: RT.border.withValues(alpha: 0.4)),
              ),
            ),
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(8, 4, 8, 4),
                child: Row(
                  children: [
                    IconButton(
                      onPressed: () => Navigator.of(context).maybePop(),
                      icon: Icon(
                        Icons.chevron_left,
                        size: 26,
                        color: RT.mutedForeground,
                      ),
                      tooltip: context.tr('common.back'),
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
                    IconButton(
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => const RouteStreetMapScreen(),
                        ),
                      ),
                      icon: Icon(
                        Icons.map_outlined,
                        size: 20,
                        color: RT.mutedForeground,
                      ),
                      tooltip: context.tr('routeMap.streetMap'),
                    ),
                  ],
                ),
              ),
            ),
          ),
          Expanded(
            child: ListView(
              controller: _scroll,
              padding: EdgeInsets.zero,
              children: [
                _canvas(context, route, stops, pos, eyebrow, th, canvasH),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 0, 20, 0),
                  child: Transform.translate(
                    offset: const Offset(0, -12),
                    child: _stats(context, route, stops),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 40),
                  child: AnimatedBuilder(
                    animation: _c,
                    builder: (_, _) => _path(context, stops, route.writing, th),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _canvas(
    BuildContext context,
    RRoute route,
    List<RStop> stops,
    List<Offset> pos,
    String eyebrow,
    bool th,
    double h,
  ) {
    return SizedBox(
      height: h,
      child: LayoutBuilder(
        builder: (context, box) {
          final w = box.maxWidth;
          return AnimatedBuilder(
            animation: Listenable.merge([_c, _scroll]),
            builder: (context, _) {
              final off = _scroll.hasClients ? _scroll.offset : 0.0;
              final par = (off / 400).clamp(0.0, 1.0) * 60;
              final fade = 1 - (off / 300).clamp(0.0, 1.0) * 0.5;
              final pts = [for (final p in pos) Offset(p.dx * w, p.dy * h)];
              final draw = Curves.easeInOut.transform(
                (_c.value * 2600 / 1800).clamp(0.0, 1.0),
              );
              return ClipRect(
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    // Depth gradient.
                    DecoratedBox(
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topCenter,
                          end: Alignment.bottomCenter,
                          colors: [
                            const Color(0xFF0C1220),
                            const Color(0xFF0E1522),
                            RT.background,
                          ],
                        ),
                      ),
                    ),
                    // Coral glow at the bottom.
                    Positioned(
                      left: -w * 0.1,
                      right: -w * 0.1,
                      bottom: -90,
                      height: 220,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: RadialGradient(
                            colors: [
                              RT.accent.withValues(alpha: 0.35),
                              Colors.transparent,
                            ],
                            stops: const [0, 0.7],
                          ),
                        ),
                      ),
                    ),
                    // Topo texture, parallax.
                    Positioned(
                      left: 0,
                      right: 0,
                      top: par,
                      height: h * 1.2,
                      child: Opacity(
                        opacity: 0.3 * fade,
                        child: Image.asset(
                          'assets/images/topo-pattern.webp',
                          fit: BoxFit.cover,
                          colorBlendMode: BlendMode.screen,
                        ),
                      ),
                    ),
                    CustomPaint(painter: _PathPainter(pts, draw)),
                    for (var i = 0; i < stops.length; i++)
                      _pin(i, pts[i], i == stops.length - 1),
                    Positioned(
                      left: 20,
                      right: 20,
                      bottom: 20,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            th ? eyebrow : eyebrow.toUpperCase(),
                            style: rtText(
                              context,
                              family: RTFont.mono,
                              size: 10,
                              weight: FontWeight.w700,
                              color: RT.accent,
                              letterSpacing: 2.4,
                            ),
                          ),
                          const SizedBox(height: 4),
                          route.writing
                              ? const Skeleton(width: 220, height: 24)
                              : Text(
                                  route.name,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: rtText(
                                    context,
                                    family: RTFont.display,
                                    size: 24,
                                    weight: FontWeight.w700,
                                    height: 1.2,
                                  ),
                                ),
                        ],
                      ),
                    ),
                  ],
                ),
              );
            },
          );
        },
      ),
    );
  }

  Widget _pin(int i, Offset p, bool last) {
    // Spring in at 0.4 s + 0.12 s per pin (v1.0 timing).
    final start = (400 + i * 120) / 2600;
    final t = ((_c.value - start) / (500 / 2600)).clamp(0.0, 1.0);
    final scale = Curves.elasticOut.transform(t);
    return Positioned(
      left: p.dx - 20,
      top: p.dy - 20,
      width: 40,
      height: 40,
      child: Transform.scale(
        scale: scale,
        child: Opacity(
          opacity: t.clamp(0.0, 1.0),
          child: Stack(
            clipBehavior: Clip.none,
            alignment: Alignment.center,
            children: [
              if (last) _Ping(),
              Container(
                width: 40,
                height: 40,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  gradient: RT.gradientAccent,
                  shape: BoxShape.circle,
                  border: Border.all(color: RT.background, width: 2),
                  boxShadow: [
                    BoxShadow(
                      color: RT.accent.withValues(alpha: 0.4),
                      blurRadius: 14,
                      offset: const Offset(0, 6),
                    ),
                  ],
                ),
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    Container(
                      margin: const EdgeInsets.all(2),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: RadialGradient(
                          center: const Alignment(-0.4, -0.5),
                          radius: 0.9,
                          colors: [
                            Colors.white.withValues(alpha: 0.35),
                            Colors.transparent,
                          ],
                          stops: const [0, 0.55],
                        ),
                      ),
                    ),
                    Text(
                      '${i + 1}',
                      style: rtText(
                        context,
                        family: RTFont.mono,
                        size: 12,
                        weight: FontWeight.w700,
                        color: RT.accentForeground,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _stats(BuildContext context, RRoute route, List<RStop> stops) {
    return Container(
      padding: const EdgeInsets.all(6),
      decoration: BoxDecoration(
        color: RT.surface2,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: RT.border.withValues(alpha: 0.6)),
        boxShadow: [
          BoxShadow(
            color: RT.background.withValues(alpha: 0.4),
            blurRadius: 14,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Row(
        children: [
          _Stat(
            Icons.place_outlined,
            '${stops.length}',
            context.tr('routeMap.stops'),
          ),
          _Stat(
            Icons.directions_walk,
            route.totalDistance.replaceAll(' ', ''),
            context.tr('routeMap.distance'),
          ),
          _Stat(
            Icons.schedule,
            durationLabel(context, route.totalDwell),
            context.tr('routeMap.time'),
          ),
          _Stat(
            Icons.wb_sunny_outlined,
            route.daypart != null ? daypartLabel(context, route.daypart) : '—',
            context.tr('routeMap.daypart'),
          ),
        ],
      ),
    );
  }

  Widget _path(BuildContext context, List<RStop> stops, bool writing, bool th) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Container(
                height: 1,
                color: RT.border.withValues(alpha: 0.5),
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              child: Text(
                th
                    ? context.tr('routeMap.path')
                    : context.tr('routeMap.path').toUpperCase(),
                style: rtText(
                  context,
                  family: RTFont.mono,
                  size: 10,
                  weight: FontWeight.w700,
                  color: RT.mutedForeground,
                  letterSpacing: 2.4,
                ),
              ),
            ),
            Expanded(
              child: Container(
                height: 1,
                color: RT.border.withValues(alpha: 0.5),
              ),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Stack(
          children: [
            // Vertical rail.
            Positioned(
              left: 15,
              top: 8,
              bottom: 8,
              width: 1,
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      RT.accent.withValues(alpha: 0.6),
                      RT.accent.withValues(alpha: 0.2),
                      Colors.transparent,
                    ],
                  ),
                ),
              ),
            ),
            Column(
              children: [
                for (var i = 0; i < stops.length; i++) ...[
                  _card(context, i, stops[i]),
                  if (i < stops.length - 1 &&
                      stops[i + 1].distance.isNotEmpty &&
                      stops[i + 1].distance != 'Start')
                    Padding(
                      padding: const EdgeInsets.only(
                        left: 44,
                        top: 4,
                        bottom: 4,
                      ),
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child: Text(
                          '↓ ${stops[i + 1].distance}',
                          style: rtText(
                            context,
                            family: RTFont.mono,
                            size: 10,
                            color: RT.mutedForeground.withValues(alpha: 0.8),
                          ),
                        ),
                      ),
                    )
                  else
                    const SizedBox(height: 12),
                ],
              ],
            ),
          ],
        ),
      ],
    );
  }

  Widget _card(BuildContext context, int i, RStop s) {
    // Fade/slide in after the pins, 60 ms apart (v1.0).
    final start = (600 + i * 60) / 2600;
    final t = ((_c.value - start) / (400 / 2600)).clamp(0.0, 1.0);
    return Opacity(
      opacity: t,
      child: Transform.translate(
        offset: Offset(-10 * (1 - t), 0),
        child: IntrinsicHeight(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              SizedBox(
                width: 32,
                child: Align(
                  alignment: Alignment.topCenter,
                  child: Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Container(
                      width: 12,
                      height: 12,
                      decoration: BoxDecoration(
                        color: RT.accent,
                        shape: BoxShape.circle,
                        border: Border.all(color: RT.background, width: 3),
                        boxShadow: [
                          BoxShadow(
                            color: RT.accent.withValues(alpha: 0.4),
                            blurRadius: 4,
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: GestureDetector(
                  onTap: () => showStopSheet(context, s),
                  child: Container(
                    decoration: BoxDecoration(
                      color: RT.surface2,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: RT.border.withValues(alpha: 0.6),
                      ),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: Row(
                      children: [
                        SizedBox(width: 80, height: 80, child: StopPhoto(s)),
                        Expanded(
                          child: Padding(
                            padding: const EdgeInsets.fromLTRB(10, 10, 12, 10),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    TypeChip(s),
                                    const SizedBox(width: 6),
                                    Text(
                                      s.time,
                                      style: rtText(
                                        context,
                                        family: RTFont.mono,
                                        size: 10,
                                        color: RT.mutedForeground,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 3),
                                Text(
                                  s.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: rtText(
                                    context,
                                    family: RTFont.display,
                                    size: 14,
                                    weight: FontWeight.w600,
                                    height: 1.25,
                                  ),
                                ),
                                if (s.category.isNotEmpty) ...[
                                  const SizedBox(height: 2),
                                  Text(
                                    s.category,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: rtText(
                                      context,
                                      size: 10,
                                      color: RT.mutedForeground,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat(this.icon, this.value, this.label);
  final IconData icon;
  final String value, label;
  @override
  Widget build(BuildContext context) {
    final th = I18nScope.of(context).lang == 'th';
    return Expanded(
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 3),
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 2),
        decoration: BoxDecoration(
          color: RT.background.withValues(alpha: 0.6),
          borderRadius: BorderRadius.circular(14),
        ),
        child: Column(
          children: [
            Icon(icon, size: 14, color: RT.accent),
            const SizedBox(height: 4),
            Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: rtText(
                context,
                family: RTFont.display,
                size: value.length > 7 ? 11 : 13,
                weight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              th ? label : label.toUpperCase(),
              style: rtText(
                context,
                family: RTFont.mono,
                size: 9,
                weight: FontWeight.w500,
                color: RT.mutedForeground,
                letterSpacing: 1.6,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _Ping extends StatefulWidget {
  @override
  State<_Ping> createState() => _PingState();
}

class _PingState extends State<_Ping> with SingleTickerProviderStateMixin {
  late final AnimationController _p = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 1),
  )..repeat();
  @override
  void dispose() {
    _p.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _p,
    builder: (_, _) => Transform.scale(
      scale: 1 + _p.value,
      child: Container(
        width: 44,
        height: 44,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: RT.accent.withValues(alpha: 0.4 * (1 - _p.value)),
        ),
      ),
    ),
  );
}

/// The day as a dashed, glowing line that draws itself in 1.8 s.
class _PathPainter extends CustomPainter {
  _PathPainter(this.pts, this.t);
  final List<Offset> pts;
  final double t;

  @override
  void paint(Canvas canvas, Size s) {
    if (pts.length < 2) return;
    final path = Path()..moveTo(pts.first.dx, pts.first.dy);
    for (final p in pts.skip(1)) {
      path.lineTo(p.dx, p.dy);
    }
    final total = path.computeMetrics().fold<double>(0, (a, m) => a + m.length);
    final shader = LinearGradient(
      begin: Alignment.topCenter,
      end: Alignment.bottomCenter,
      colors: [
        RT.accent.withValues(alpha: 0.9),
        RT.accent.withValues(alpha: 0.45),
      ],
    ).createShader(Offset.zero & s);
    final glow = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 5
      ..strokeCap = StrokeCap.round
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4)
      ..color = RT.accent.withValues(alpha: 0.35);
    final line = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.4
      ..strokeCap = StrokeCap.round
      ..shader = shader;
    double drawn = 0;
    final limit = total * t;
    for (final PathMetric m in path.computeMetrics()) {
      double d = 0;
      while (d < m.length && drawn < limit) {
        const dash = 7.0, gap = 5.0;
        final end = math.min(math.min(d + dash, m.length), d + (limit - drawn));
        final seg = m.extractPath(d, end);
        canvas.drawPath(seg, glow);
        canvas.drawPath(seg, line);
        drawn += (end - d) + gap;
        d = end + gap;
      }
    }
  }

  @override
  bool shouldRepaint(_PathPainter o) => o.t != t || o.pts != pts;
}
