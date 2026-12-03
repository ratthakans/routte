import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import '../core/labels.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import 'route_models.dart';
import 'route_store.dart';
import 'stop_sheet.dart';

/// Every stop where it actually is, in order. The dashed line joins them in
/// visiting order — it is the order, not a walking path. Same OpenStreetMap
/// tiles as the web app's Leaflet map.
class RouteStreetMapScreen extends StatelessWidget {
  const RouteStreetMapScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final route = RouteStore.I.current;
    if (route == null) return const Scaffold();
    final stops = route.stops;
    final pts = [
      for (final s in stops)
        if (s.lat != null && s.lng != null) LatLng(s.lat!, s.lng!),
    ];
    final th = I18nScope.of(context).lang == 'th';
    String eyebrow = cityDisplayName(context, route.city);
    if (route.daypart != null) {
      eyebrow += ' · ${daypartLabel(context, route.daypart)}';
    }
    return Scaffold(
      body: Column(
        children: [
          SafeArea(
            bottom: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(8, 4, 8, 6),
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
                  const SizedBox(width: 48),
                ],
              ),
            ),
          ),
          SizedBox(
            height: MediaQuery.of(context).size.height * 0.46,
            child: pts.isEmpty
                ? const SizedBox.shrink()
                : FlutterMap(
                    options: MapOptions(
                      initialCameraFit: pts.length > 1
                          ? CameraFit.bounds(
                              bounds: LatLngBounds.fromPoints(pts),
                              padding: const EdgeInsets.all(40),
                              maxZoom: 16,
                            )
                          : null,
                      initialCenter: pts.first,
                      initialZoom: 15,
                      interactionOptions: const InteractionOptions(
                        flags: InteractiveFlag.all & ~InteractiveFlag.rotate,
                      ),
                    ),
                    children: [
                      TileLayer(
                        urlTemplate:
                            'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                        userAgentPackageName: 'to.routte.app',
                        maxZoom: 19,
                      ),
                      PolylineLayer(
                        polylines: [
                          Polyline(
                            points: pts,
                            color: RT.accent.withValues(alpha: 0.85),
                            strokeWidth: 3,
                            pattern: StrokePattern.dashed(
                              segments: const [6, 8],
                            ),
                          ),
                        ],
                      ),
                      MarkerLayer(
                        markers: [
                          for (var i = 0; i < stops.length; i++)
                            if (stops[i].lat != null && stops[i].lng != null)
                              Marker(
                                point: LatLng(stops[i].lat!, stops[i].lng!),
                                width: 34,
                                height: 34,
                                child: GestureDetector(
                                  onTap: () => showStopSheet(context, stops[i]),
                                  child: Container(
                                    alignment: Alignment.center,
                                    decoration: BoxDecoration(
                                      color: RT.accent,
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                        color: Colors.white,
                                        width: 2,
                                      ),
                                      boxShadow: const [
                                        BoxShadow(
                                          color: Color(0x66000000),
                                          blurRadius: 8,
                                          offset: Offset(0, 2),
                                        ),
                                      ],
                                    ),
                                    child: Text(
                                      '${i + 1}',
                                      style: const TextStyle(
                                        color: Color(0xFF111111),
                                        fontWeight: FontWeight.w700,
                                        fontSize: 13,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                        ],
                      ),
                      SimpleAttributionLayer(
                        builder: (_) => Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 6,
                            vertical: 2,
                          ),
                          color: Colors.white70,
                          child: const Text(
                            '© OpenStreetMap',
                            style: TextStyle(
                              fontSize: 10,
                              color: Color(0xFF333333),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
          ),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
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
                Text(
                  route.name,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: rtText(
                    context,
                    family: RTFont.display,
                    size: 22,
                    weight: FontWeight.w700,
                    height: 1.3,
                  ),
                ),
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: RT.surface2,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: RT.border.withValues(alpha: 0.6)),
                  ),
                  child: Row(
                    children: [
                      _Stat(
                        Icons.place,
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
                        route.daypart != null
                            ? daypartLabel(context, route.daypart)
                            : '—',
                        context.tr('routeMap.daypart'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 20),
                for (var i = 0; i < stops.length; i++)
                  _MapStopRow(i, stops[i], route.writing),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat(this.icon, this.value, this.label);
  final IconData icon;
  final String value, label;
  @override
  Widget build(BuildContext context) => Expanded(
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
            size: 13,
            weight: FontWeight.w700,
          ),
        ),
        Text(
          label,
          maxLines: 1,
          style: rtText(context, size: 10, color: RT.mutedForeground),
        ),
      ],
    ),
  );
}

class _MapStopRow extends StatelessWidget {
  const _MapStopRow(this.i, this.stop, this.writing);
  final int i;
  final RStop stop;
  final bool writing;
  @override
  Widget build(BuildContext context) => GestureDetector(
    onTap: () => showStopSheet(context, stop),
    behavior: HitTestBehavior.opaque,
    child: Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 26,
            height: 26,
            alignment: Alignment.center,
            decoration: BoxDecoration(color: RT.accent, shape: BoxShape.circle),
            child: Text(
              '${i + 1}',
              style: rtText(
                context,
                family: RTFont.mono,
                size: 11,
                weight: FontWeight.w700,
                color: RT.accentForeground,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${stop.time}  ${stop.name}',
                  style: rtText(
                    context,
                    family: RTFont.display,
                    size: 14,
                    weight: FontWeight.w600,
                    height: 1.3,
                  ),
                ),
                if (stop.why != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(
                      stop.why!,
                      style: rtText(
                        context,
                        size: 12,
                        height: 1.4,
                        color: RT.mutedForeground,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}
