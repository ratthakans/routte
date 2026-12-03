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
import 'route_api.dart';
import 'route_store.dart';
import 'route_widgets.dart';
import 'stop_sheet.dart';

/// Going with the Routte: one stop at a time, with live distance when the
/// phone's location is on, the way there, and a check-in that moves to the
/// next. A compact first cut of the web's Active Trip (progress is held in
/// memory for now; swap/skip sheets and the end-of-trip card come in A3).
class TripScreen extends StatefulWidget {
  const TripScreen({super.key});
  @override
  State<TripScreen> createState() => _TripScreenState();
}

class _TripScreenState extends State<TripScreen> {
  int _i = 0;
  LatLng2? _here;
  Timer? _gps;

  @override
  void initState() {
    super.initState();
    _locate();
    _gps = Timer.periodic(const Duration(seconds: 12), (_) => _locate());
  }

  @override
  void dispose() {
    _gps?.cancel();
    super.dispose();
  }

  Future<void> _locate() async {
    final p = await quietPosition();
    if (mounted && p != null) setState(() => _here = p);
  }

  @override
  Widget build(BuildContext context) {
    final route = RouteStore.I.current;
    if (route == null) return const Scaffold();
    final stops = route.stops;
    final i = _i.clamp(0, stops.length - 1);
    final stop = stops[i];
    final last = i == stops.length - 1;
    final mode = route.transport ?? 'walk';
    double? metres;
    if (_here != null && stop.lat != null && stop.lng != null) {
      metres = distanceMeters(_here!, LatLng2(stop.lat!, stop.lng!));
    }
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 4, 8, 0),
              child: Row(
                children: [
                  IconButton(
                    onPressed: () => Navigator.of(context).maybePop(),
                    icon: Icon(Icons.chevron_left, color: RT.mutedForeground),
                  ),
                  Expanded(
                    child: Text(
                      context.tr('activeTrip.stopOf', {
                        'n': i + 1,
                        'total': stops.length,
                      }),
                      textAlign: TextAlign.center,
                      style: rtText(
                        context,
                        family: RTFont.mono,
                        size: 11,
                        weight: FontWeight.w700,
                        color: RT.mutedForeground,
                        letterSpacing: 1.6,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: () => showPassportQr(context),
                    icon: Icon(Icons.qr_code_2, color: RT.accent),
                    tooltip: context.tr('nav.qr'),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
              child: Row(
                children: [
                  for (var k = 0; k < stops.length; k++)
                    Expanded(
                      child: Container(
                        height: 3,
                        margin: const EdgeInsets.symmetric(horizontal: 2),
                        decoration: BoxDecoration(
                          color: k <= i ? RT.accent : RT.muted,
                          borderRadius: BorderRadius.circular(2),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
                children: [
                  GestureDetector(
                    onTap: () => showStopSheet(context, stop),
                    child: Container(
                      height: 240,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(26),
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          StopPhoto(stop),
                          DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.bottomCenter,
                                end: Alignment.center,
                                colors: [
                                  RT.background.withValues(alpha: 0.9),
                                  RT.background.withValues(alpha: 0),
                                ],
                              ),
                            ),
                          ),
                          Positioned(
                            left: 18,
                            right: 18,
                            bottom: 16,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                if (stop.chapterTitle != null)
                                  Text(
                                    context.tr('activeTrip.chapter', {
                                      'n': i + 1,
                                      'title': stop.chapterTitle,
                                    }),
                                    style: rtText(
                                      context,
                                      family: RTFont.mono,
                                      size: 10,
                                      weight: FontWeight.w700,
                                      color: RT.accent,
                                      letterSpacing: 1.4,
                                    ),
                                  ),
                                Text(
                                  stop.name,
                                  style: rtText(
                                    context,
                                    family: RTFont.display,
                                    size: 24,
                                    weight: FontWeight.w700,
                                    height: 1.25,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      TypeChip(stop),
                      OpenFlags(stop),
                      LiveChips(stop),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: RT.surface2,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: RT.border),
                    ),
                    child: Row(
                      children: [
                        Icon(Icons.near_me_outlined, color: RT.accent),
                        const SizedBox(width: 12),
                        Expanded(
                          child: metres != null
                              ? Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      context.tr('activeTrip.liveDistance'),
                                      style: rtText(
                                        context,
                                        size: 10,
                                        color: RT.mutedForeground,
                                      ),
                                    ),
                                    Text(
                                      metres < 1000
                                          ? '${metres.round()} m'
                                          : '${(metres / 1000).toStringAsFixed(1)} km',
                                      style: rtText(
                                        context,
                                        family: RTFont.display,
                                        size: 20,
                                        weight: FontWeight.w700,
                                      ),
                                    ),
                                    Text(
                                      context.tr('activeTrip.etaLine', {
                                        'min': etaMinutes(metres, mode),
                                        'transport': context.tr(
                                          'profile.transports.$mode',
                                        ),
                                      }),
                                      style: rtText(
                                        context,
                                        size: 11,
                                        color: RT.mutedForeground,
                                      ),
                                    ),
                                  ],
                                )
                              : Text(
                                  stop.distance.isEmpty
                                      ? context.tr('activeTrip.gpsLocating')
                                      : stop.distance,
                                  style: rtText(
                                    context,
                                    size: 13,
                                    color: RT.mutedForeground,
                                  ),
                                ),
                        ),
                      ],
                    ),
                  ),
                  if (stop.why != null || route.writing) ...[
                    const SizedBox(height: 16),
                    WhyLine(why: stop.why, writing: route.writing),
                  ],
                  if (stop.bestMoment != null) ...[
                    const SizedBox(height: 16),
                    Text(
                      I18nScope.of(context).lang == 'th'
                          ? context.tr('activeTrip.theMoment')
                          : context.tr('activeTrip.theMoment').toUpperCase(),
                      style: rtText(
                        context,
                        family: RTFont.mono,
                        size: 10,
                        weight: FontWeight.w700,
                        color: RT.accent,
                        letterSpacing: 2,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      stop.bestMoment!,
                      style: rtText(
                        context,
                        family: RTFont.serif,
                        size: 16,
                        style: FontStyle.italic,
                        height: 1.45,
                      ),
                    ),
                  ],
                  if (stop.category.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(top: 14),
                      child: Text(
                        categoryLabel(context, stop.category),
                        style: rtText(
                          context,
                          size: 12,
                          color: RT.mutedForeground,
                        ),
                      ),
                    ),
                  const SizedBox(height: 12),
                  GestureDetector(
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => WalkScreen(here: _here, fromTrip: true),
                      ),
                    ),
                    child: Text(
                      context.tr('activeTrip.walkAround'),
                      style: rtText(
                        context,
                        size: 12,
                        weight: FontWeight.w700,
                        color: RT.accent,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 14),
              child: Row(
                children: [
                  Expanded(
                    child: SoftButton(
                      label: context.tr('activeTrip.openInMaps'),
                      onTap: () => navigateTo(
                        lat: stop.lat,
                        lng: stop.lng,
                        label: stop.name,
                      ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: PrimaryButton(
                      label: last
                          ? context.tr('activeTrip.finishTrip')
                          : context.tr('activeTrip.doneNext'),
                      onTap: () {
                        HapticFeedback.mediumImpact();
                        if (last) {
                          Navigator.of(context).maybePop();
                        } else {
                          setState(() => _i = i + 1);
                        }
                      },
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
}
