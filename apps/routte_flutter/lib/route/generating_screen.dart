import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/analytics.dart';
import '../core/ref.dart';
import '../core/site.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';
import 'debug_route.dart';
import 'route_api.dart';
import 'route_models.dart';
import 'route_screen.dart';
import 'route_store.dart';

/// What Home (or Explore's picks, or "make another") asks for.
class GenRequest {
  GenRequest({
    required this.city,
    required this.transport,
    this.interests = const [],
    this.mood,
    this.daypart = 'morning',
    this.energy = 3,
    this.discovery,
    this.stops,
    this.companions,
    this.brief,
    this.picks = const [],
  });
  final String city, transport, daypart;
  final List<String> interests;
  final String? mood, discovery, companions, brief;
  final int energy;
  final int? stops;
  final List<RStop> picks;
}

const _chapterCount = 6;
const _heroChapter = 4;

/// "Routte is writing your day": the real generate-route stream, with a
/// progress bar tied to the server sequence and the day's chapters composing
/// one by one. The route is delivered as soon as it arrives — the prose
/// streams in afterwards, on the route screen.
class GeneratingScreen extends StatefulWidget {
  const GeneratingScreen({super.key, required this.request});
  final GenRequest request;
  @override
  State<GeneratingScreen> createState() => _GeneratingScreenState();
}

class _GeneratingScreenState extends State<GeneratingScreen>
    with SingleTickerProviderStateMixin {
  double _progress = 5;
  int _phase = 0;
  bool _slow = false;
  String? _error, _errCode;
  Timer? _tick, _slowTimer;
  DateTime _started = DateTime.now();
  // Cancel stops everything; "leaving" alone (the route was delivered and we
  // navigated away) must not drop the writing that streams in afterwards.
  bool _cancelled = false, _userCancelled = false, _delivered = false;
  String? _deliveredId;
  late final AnimationController _seal = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 3),
  )..repeat();

  @override
  void initState() {
    super.initState();
    // After the first frame: _run reads the language from the widget tree.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _run();
    });
  }

  @override
  void dispose() {
    _cancelled = true;
    _tick?.cancel();
    _slowTimer?.cancel();
    _seal.dispose();
    super.dispose();
  }

  Future<void> _run() async {
    _cancelled = false;
    _delivered = false;
    _deliveredId = null;
    setState(() {
      _error = null;
      _errCode = null;
      _progress = 5;
      _phase = 0;
      _slow = false;
    });
    _started = DateTime.now();
    _tick?.cancel();
    // Ease toward 95%: always creeping, never claiming done. A cache hit
    // resolves in under a second and jumps to 100.
    _tick = Timer.periodic(const Duration(milliseconds: 120), (_) {
      if (!mounted) return;
      final el = DateTime.now().difference(_started).inMilliseconds;
      setState(() {
        _progress = math.min(95, 5 + 90 * (1 - math.exp(-el / 4500)));
        _phase = el < 1500
            ? 0
            : el < 5000
            ? 1
            : el < 11000
            ? 2
            : 3;
      });
    });
    _slowTimer?.cancel();
    _slowTimer = Timer(const Duration(seconds: 15), () {
      if (mounted) setState(() => _slow = true);
    });

    final r = widget.request;
    final lang = I18nScope.of(context).lang;
    if (kDebugMode && devSampleRoute) {
      // A made-up day for looking at the screens without an account.
      await Future<void>.delayed(Duration(milliseconds: devGenHoldMs));
      if (_cancelled) return;
      _deliver({...debugRoute(), '_writing': true});
      Future<void>.delayed(const Duration(seconds: 4), () {
        _applyProse(debugProse());
        final cur = RouteStore.I.current;
        if (cur != null) {
          RouteStore.I.setCurrent(cur.patch({'_writing': false}));
        }
      });
      return;
    }
    try {
      final start = r.transport == 'walk' && r.picks.isEmpty
          ? await walkStart(r.city)
          : null;
      if (_cancelled) return;
      final payload = <String, dynamic>{
        if (start != null) 'lat': start.lat,
        if (start != null) 'lng': start.lng,
        'city': r.city,
        'transport': r.transport,
        'interests': r.interests,
        'mood': r.mood,
        'daypart': r.daypart,
        'energy': r.energy,
        'pickedPoiIds': r.picks
            .map((p) => p.dbId ?? p.id)
            .where((e) => e.isNotEmpty)
            .toList(),
        if (r.stops != null) 'stops': r.stops,
        if (r.companions != null) 'companions': r.companions,
        if (r.brief != null && r.brief!.isNotEmpty) 'brief': r.brief,
        'lang': lang == 'th' ? 'th' : 'en',
        'lifestyle': {
          'social_mode': r.companions,
          if (r.discovery != null) 'discovery': r.discovery,
        },
      };

      String? serverCode;
      var opened = false, received = 0;
      try {
        final n = await RouteApi.stream(
          'generate-route',
          body: {...payload, 'stream': true},
          onOpen: () => opened = true,
          onChunk: (c) {
            received++;
            if (_userCancelled) return;
            if (c['code'] != null && c['route'] == null) {
              serverCode = c['code'].toString();
              return;
            }
            switch (c['type']) {
              case 'route':
                if (c['route'] is Map && !_cancelled) {
                  _deliver(
                    Map<String, dynamic>.from(c['route'] as Map)
                      ..['_writing'] = true,
                  );
                }
              case 'prose':
                _applyProse(c);
              case 'done':
                final cur = RouteStore.I.current;
                if (cur != null &&
                    (_deliveredId == null || cur.id == _deliveredId)) {
                  RouteStore.I.setCurrent(cur.patch({'_writing': false}));
                }
            }
          },
        );
        if (serverCode != null) {
          throw RouteApiError(serverCode!, code: serverCode);
        }
        if (n == 0 || !_delivered) throw RouteApiError('Empty stream');
        return;
      } on RouteApiError catch (e) {
        if (_cancelled && !_delivered) return;
        if (_delivered) return; // a prose failure is not worth a second day
        if (e.code != null) rethrow;
        if (opened || received > 0) rethrow;
        // The stream never opened: fall back to one buffered request.
      }

      final data = await RouteApi.invoke(
        'generate-route',
        payload,
        timeout: const Duration(seconds: 75),
      );
      if (_cancelled) return;
      _deliver(data);
    } on RouteApiError catch (e) {
      _fail(e.message, e.code);
    } catch (e) {
      _fail(e.toString(), null);
    }
  }

  void _fail(String message, String? code) {
    if (!mounted || _cancelled) return;
    _tick?.cancel();
    _slowTimer?.cancel();
    HapticFeedback.heavyImpact();
    setState(() {
      _error = message;
      _errCode = code;
    });
  }

  void _deliver(Map<String, dynamic> raw) {
    if (_delivered || _cancelled) return;
    final route = RRoute(raw);
    if (route.stops.isEmpty) {
      _fail('No route returned', null);
      return;
    }
    _delivered = true;
    _deliveredId = route.id;
    // The member's own picks keep the first slots, deduped against the rest.
    final picks = widget.request.picks;
    var stops = route.stops;
    if (picks.isNotEmpty) {
      final merged = <RStop>[
        for (var i = 0; i < picks.length; i++)
          picks[i].patch({
            'id': picks[i].j['id'] ?? 'pick-$i',
            'time': i < route.stops.length ? route.stops[i].time : '',
            'placeId':
                picks[i].placeId ??
                (i < route.stops.length ? route.stops[i].placeId : null),
          }),
        ...route.stops.skip(picks.length),
      ];
      final seen = <String>{};
      stops = merged.where((s) {
        final k = s.dbId ?? s.placeId ?? s.id;
        if (k.isEmpty) return true;
        return seen.add(k);
      }).toList();
    }
    final finalRoute = route.withStops(stops);
    RouteStore.I.setCurrent(finalRoute);
    HapticFeedback.mediumImpact();
    if (!mounted) return;
    setState(() => _progress = 100);
    Future.delayed(const Duration(milliseconds: 300), () {
      if (!mounted || _cancelled) return;
      Navigator.of(context).pushReplacement(
        PageRouteBuilder(
          pageBuilder: (_, _, _) => const RouteScreen(),
          transitionsBuilder: (_, a, _, c) =>
              FadeTransition(opacity: a, child: c),
        ),
      );
    });
  }

  /// The writing is folded into whatever is in the store right now, not the
  /// route we delivered — they may have removed a stop in the meantime.
  void _applyProse(Map<String, dynamic> patch) {
    final cur = RouteStore.I.current;
    if (cur == null || (_deliveredId != null && cur.id != _deliveredId)) return;
    final byId = <String, Map<String, dynamic>>{};
    for (final w in (patch['stops'] as List? ?? const [])) {
      if (w is Map && w['placeId'] != null) {
        byId['${w['placeId']}'] = Map<String, dynamic>.from(w);
      }
    }
    final next = cur
        .patch({
          if (patch['name'] != null) 'name': patch['name'],
          if (patch['concept'] != null) 'concept': patch['concept'],
          if (patch['momentOfDay'] != null) 'momentOfDay': patch['momentOfDay'],
          if (patch['openingLine'] != null) 'openingLine': patch['openingLine'],
          if (patch['closingLine'] != null) 'closingLine': patch['closingLine'],
        })
        .withStops([
          for (final s in cur.stops)
            byId.containsKey('${s.placeId}')
                ? s.patch(byId['${s.placeId}']!)
                : s,
        ]);
    RouteStore.I.setCurrent(next);
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) return _errorView(context);
    final phases = context.trList(
      widget.request.picks.isNotEmpty
          ? 'generating.phasesPicks'
          : 'generating.phases',
    );
    final chapters = context.trList('generating.chapters');
    final count = math.min(
      _chapterCount,
      widget.request.stops ?? _chapterCount,
    );
    final hero = count == _chapterCount ? _heroChapter : count - 2;
    final done = math.max(
      0,
      math.min(count, ((_progress - 5) / 90 * count).floor()),
    );
    return Scaffold(
      body: SafeArea(
        child: Stack(
          children: [
            Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 24),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 320),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      _seal_(),
                      const SizedBox(height: 24),
                      Text(
                        context.tr('generating.writingEyebrow').toUpperCase(),
                        style: rtText(
                          context,
                          size: 10,
                          weight: FontWeight.w700,
                          color: RT.accent,
                          letterSpacing: 1.2,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        context.tr('generating.writingTitle'),
                        textAlign: TextAlign.center,
                        style: rtText(
                          context,
                          family: RTFont.serif,
                          size: 26,
                          style: FontStyle.italic,
                          height: 1.25,
                        ),
                      ),
                      const SizedBox(height: 24),
                      for (var i = 0; i < count && i < chapters.length; i++)
                        _chapter(context, chapters[i], i, done, hero),
                      const SizedBox(height: 14),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(4),
                        child: Container(
                          height: 4,
                          color: RT.muted,
                          alignment: Alignment.centerLeft,
                          child: FractionallySizedBox(
                            widthFactor: (_progress / 100).clamp(0, 1),
                            child: Container(color: RT.accent),
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      Text(
                        phases.isEmpty
                            ? ''
                            : phases[math.min(_phase, phases.length - 1)],
                        textAlign: TextAlign.center,
                        style: rtText(
                          context,
                          size: 12,
                          color: RT.mutedForeground,
                        ),
                      ),
                      if (_slow) ...[
                        const SizedBox(height: 6),
                        Text(
                          context.tr('generating.slow'),
                          textAlign: TextAlign.center,
                          style: rtText(
                            context,
                            size: 11,
                            color: RT.mutedForeground.withValues(alpha: 0.7),
                          ),
                        ),
                      ],
                      const SizedBox(height: 6),
                      TextButton(
                        onPressed: () {
                          _cancelled = true;
                          _userCancelled = true;
                          Navigator.of(context).maybePop();
                        },
                        child: Text(
                          context.tr('common.cancel'),
                          style: rtText(
                            context,
                            size: 12,
                            color: RT.mutedForeground,
                          ).copyWith(decoration: TextDecoration.underline),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: 16,
              child: Text(
                context.tr('common.tagline').toUpperCase(),
                textAlign: TextAlign.center,
                style: rtText(
                  context,
                  family: RTFont.mono,
                  size: 10,
                  color: RT.mutedForeground.withValues(alpha: 0.6),
                  letterSpacing: 2.2,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  /// Routte seal — a composing mark: contour lines, a pulsing frame, a scan line.
  Widget _seal_() => SizedBox(
    width: 80,
    height: 80,
    child: AnimatedBuilder(
      animation: _seal,
      builder: (_, _) {
        final t = _seal.value;
        final pulse = 0.3 + 0.5 * (0.5 + 0.5 * math.sin(t * 2 * math.pi));
        final y = 80 * (t < 0.5 ? t * 2 : (1 - t) * 2);
        return ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: Stack(
            fit: StackFit.expand,
            children: [
              Image.asset('assets/images/topo-pattern.webp', fit: BoxFit.cover),
              ColoredBox(color: RT.background.withValues(alpha: 0.2)),
              Positioned(
                left: 0,
                right: 0,
                top: y - 1,
                height: 2,
                child: ColoredBox(color: RT.accent.withValues(alpha: 0.6)),
              ),
              DecoratedBox(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    width: 2,
                    color: RT.accent.withValues(alpha: pulse * 0.8),
                  ),
                ),
              ),
            ],
          ),
        );
      },
    ),
  );

  Widget _chapter(BuildContext c, String label, int i, int done, int hero) {
    final isDone = i < done, active = i == done, isHero = i == hero;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: AnimatedOpacity(
        duration: const Duration(milliseconds: 400),
        opacity: isDone || active ? 1 : 0.28,
        child: Row(
          children: [
            Container(
              width: 20,
              height: 20,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: isDone ? RT.gradientAccent : null,
                border: isDone
                    ? null
                    : Border.all(
                        color: active
                            ? RT.accent.withValues(alpha: 0.6)
                            : RT.border,
                      ),
              ),
              child: isDone
                  ? Icon(Icons.check, size: 12, color: RT.accentForeground)
                  : active
                  ? Center(
                      child: Container(
                        width: 6,
                        height: 6,
                        decoration: BoxDecoration(
                          color: RT.accent,
                          shape: BoxShape.circle,
                        ),
                      ),
                    )
                  : null,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: isDone || active
                  ? Text(
                      isHero ? '$label ✦' : label,
                      style: rtText(
                        c,
                        family: RTFont.display,
                        size: 14,
                        weight: isHero ? FontWeight.w700 : FontWeight.w500,
                        color: isHero ? RT.accent : RT.foreground,
                      ),
                    )
                  : Align(
                      alignment: Alignment.centerLeft,
                      child: FractionallySizedBox(
                        widthFactor: 0.6,
                        child: Container(
                          height: 12,
                          decoration: BoxDecoration(
                            color: RT.surface2,
                            borderRadius: BorderRadius.circular(4),
                          ),
                        ),
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _seePass() async {
    Analytics.track('pass_buy_click', {
      'slug': Site.passSlug,
      'source': 'app_free_limit',
    });
    await Site.open(Site.passSales(await PassRef.current()));
  }

  Widget _errorView(BuildContext context) {
    final code = _errCode;
    if (code == 'free_limit') {
      return Scaffold(
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 64,
                    height: 64,
                    decoration: BoxDecoration(
                      gradient: RT.gradientAccent,
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: Icon(
                      Icons.confirmation_number_outlined,
                      size: 28,
                      color: RT.accentForeground,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    context.tr('generating.limitTitle'),
                    textAlign: TextAlign.center,
                    style: rtText(
                      context,
                      family: RTFont.display,
                      size: 20,
                      weight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 300),
                    child: Text(
                      context.tr('generating.limitBody'),
                      textAlign: TextAlign.center,
                      style: rtText(
                        context,
                        size: 13,
                        color: RT.mutedForeground,
                        height: 1.5,
                      ),
                    ),
                  ),
                  const SizedBox(height: 24),
                  // Pro stays hidden until it is decided; the pass is what
                  // there is to offer here, sold on the web.
                  PrimaryButton(
                    label: context.tr('generating.limitPass'),
                    icon: Icons.confirmation_number_outlined,
                    onTap: _seePass,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    context.tr('home.buyNote'),
                    textAlign: TextAlign.center,
                    style: rtText(context, size: 12, color: RT.mutedForeground),
                  ),
                  const SizedBox(height: 16),
                  SoftButton(
                    label: context.tr('generating.backHome'),
                    onTap: () => Navigator.of(context).maybePop(),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }
    final noPois = code == 'no_pois';
    final daily = code == 'daily_limit';
    final message = daily
        ? context.tr('generating.dailyLimit')
        : code == 'retry'
        ? context.tr('generating.retryLater')
        : '$_error${noPois ? context.tr('generating.noPoisHint') : ''}';
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 56,
                  height: 56,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: RT.destructive.withValues(alpha: 0.1),
                  ),
                  child: Icon(
                    Icons.error_outline,
                    size: 24,
                    color: RT.destructive,
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  context.tr('generating.failedTitle'),
                  textAlign: TextAlign.center,
                  style: rtText(
                    context,
                    family: RTFont.display,
                    size: 18,
                    weight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 6),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 300),
                  child: Text(
                    message,
                    textAlign: TextAlign.center,
                    style: rtText(context, size: 12, color: RT.mutedForeground),
                  ),
                ),
                const SizedBox(height: 22),
                if (!daily)
                  PrimaryButton(
                    label: noPois
                        ? context.tr('generating.changeCity')
                        : context.tr('generating.tryAgain'),
                    onTap: () =>
                        noPois ? Navigator.of(context).maybePop() : _run(),
                  ),
                const SizedBox(height: 10),
                SoftButton(
                  label: context.tr('generating.backHome'),
                  onTap: () => Navigator.of(context).maybePop(),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
