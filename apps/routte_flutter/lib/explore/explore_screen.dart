import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/labels.dart';
import '../i18n/i18n.dart';
import '../route/generating_screen.dart';
import '../route/route_api.dart';
import '../route/route_models.dart';
import '../route/stop_sheet.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';
import '../widgets/stop_photo.dart';

/// What the member has picked in Explore, to build a Routte around.
class Picks extends ChangeNotifier {
  Picks._();
  static final I = Picks._();
  final List<RStop> items = [];
  bool has(RStop s) => items.any((e) => e.id == s.id);
  void toggle(RStop s) {
    if (has(s)) {
      items.removeWhere((e) => e.id == s.id);
    } else {
      items.add(s);
    }
    notifyListeners();
  }

  void clear() {
    items.clear();
    notifyListeners();
  }
}

RStop _fromRow(Map<String, dynamic> r) {
  String? s(String k) {
    final v = r[k];
    return v is String && v.trim().isNotEmpty ? v.trim() : null;
  }

  final type = r['type'] as String?;
  final ex =
      s('explore_category') ?? (type == 'commercial' ? 'food' : 'places');
  return RStop({
    'id': '${r['id']}',
    'dbId': '${r['id']}',
    'name': r['name'],
    'category': s('category') ?? 'Place',
    'type': type,
    'lat': r['lat'],
    'lng': r['lng'],
    'photoUrl': r['photo_url'],
    'description': s('description'),
    'highlights': r['highlights'],
    'placeId': s('place_id'),
    'dwellMinutes': r['dwell_minutes'] ?? 50,
    'openingHours': s('opening_hours'),
    'story': s('story'),
    'hostName': s('host_name'),
    'hostRole': s('host_role'),
    'verified': r['verified'] == true,
    '_explore': ex,
    'facts': {
      'area': s('neighbourhood') ?? s('district') ?? s('area'),
      'category': s('category'),
      'priceLevel': s('price_range'),
    },
  });
}

/// Explore: Routte's own places for the city, searchable, by tab. A place with
/// a local's story comes first; one without shows plain facts, never prose.
/// Pick a few and "Build Routte" makes a day around them.
class ExploreScreen extends StatefulWidget {
  const ExploreScreen({super.key});
  @override
  State<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends State<ExploreScreen> {
  List<RStop> _all = [];
  bool _loading = true, _failed = false;
  String _tab = 'places', _q = '', _sort = 'local';
  String _city = 'Chiang Mai, Thailand';
  int _visible = 12, _ready = -1;
  LatLng2? _here;
  final _scroll = ScrollController();
  final _search = TextEditingController();

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 600) {
        setState(() => _visible += 12);
      }
    });
    Picks.I.addListener(_p);
    _load();
    quietPosition().then((p) {
      if (mounted && p != null) setState(() => _here = p);
    });
  }

  void _p() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    Picks.I.removeListener(_p);
    _scroll.dispose();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _failed = false;
    });
    final prefs = await SharedPreferences.getInstance();
    _city = prefs.getString('home.city') ?? 'Chiang Mai, Thailand';
    final name = _city.split(',').first.trim();
    try {
      final rows = await Supabase.instance.client
          .from('pois')
          .select('*')
          .eq('is_active', true)
          .ilike('city', '$name%')
          .limit(600);
      final list = [
        for (final r in rows) _fromRow(Map<String, dynamic>.from(r)),
      ];
      list.sort((a, b) => _score(b).compareTo(_score(a)));
      if (!mounted) return;
      setState(() {
        _all = list;
        _loading = false;
      });
      try {
        final d = await Supabase.instance.client.rpc(
          'network_stats',
          params: {'p_city': name},
        );
        if (mounted && d is Map && d['ready'] is num) {
          setState(() => _ready = (d['ready'] as num).round());
        }
      } catch (_) {}
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _failed = true;
        });
      }
    }
  }

  // Local knowledge first (a story, a host, verified) — never stars × reviews.
  int _score(RStop s) =>
      (s.story != null ? 1000 : 0) +
      (s.hostName != null ? 500 : 0) +
      (s.j['verified'] == true ? 100 : 0);

  double? _dist(RStop s) => (_here != null && s.lat != null && s.lng != null)
      ? distanceMeters(_here!, LatLng2(s.lat!, s.lng!))
      : null;

  List<RStop> get _shown {
    final q = _q.trim().toLowerCase();
    final compact = _all.length < 24;
    var base = (q.isNotEmpty || compact)
        ? _all
        : _all.where((s) => s.j['_explore'] == _tab).toList();
    if (q.isNotEmpty) {
      base = base
          .where(
            (s) => [
              s.name,
              s.category,
              categoryLabel(context, s.category),
              s.description ?? '',
              s.highlights.join(' '),
            ].join(' ').toLowerCase().contains(q),
          )
          .toList();
    }
    if (_sort == 'nearest' && _here != null) {
      base = [...base]
        ..sort(
          (a, b) => (_dist(a) ?? double.infinity).compareTo(
            _dist(b) ?? double.infinity,
          ),
        );
    }
    return base;
  }

  void _build() {
    final picks = [...Picks.I.items];
    final s = I18nScope.of(context);
    final h = DateTime.now().hour;
    Picks.I.clear();
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => GeneratingScreen(
          request: GenRequest(
            city: _city,
            transport: 'walk',
            daypart: h < 11
                ? 'morning'
                : h < 16
                ? 'afternoon'
                : h < 19
                ? 'evening'
                : 'night',
            picks: picks,
            stops: null,
          ),
        ),
      ),
    );
    HapticFeedback.mediumImpact();
    // ignore: unnecessary_statements
    s;
  }

  String _distLabel(RStop s) {
    final d = _dist(s);
    if (d == null) return '';
    final m = etaMinutes(d, 'walk');
    return context.tr('explore.walkMin', {'min': m});
  }

  @override
  Widget build(BuildContext context) {
    final th = I18nScope.of(context).lang == 'th';
    final items = _shown;
    final tabs = ['places', 'food', 'activities'];
    final cityLabel = cityDisplayName(context, _city);
    final count = Picks.I.items.length;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Stack(
          children: [
            ListView.builder(
              controller: _scroll,
              padding: EdgeInsets.fromLTRB(16, 8, 16, count > 0 ? 170 : 110),
              itemCount:
                  1 +
                  (items.isEmpty
                      ? 1
                      : (items.length.clamp(0, _visible) / 2).ceil()),
              itemBuilder: (ctx, i) {
                if (i == 0) return _header(context, th, cityLabel, tabs);
                if (items.isEmpty) return _empty(context, cityLabel);
                final shown = items.length.clamp(0, _visible);
                Widget cell(int k) {
                  if (k >= shown) return const SizedBox.shrink();
                  final s = items[k];
                  return _Card(
                    stop: s,
                    picked: Picks.I.has(s),
                    distance: _distLabel(s),
                    onTap: () => showStopSheet(context, s),
                    onPick: () {
                      HapticFeedback.lightImpact();
                      Picks.I.toggle(s);
                    },
                  );
                }

                final k = (i - 1) * 2;
                return Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: IntrinsicHeight(
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Expanded(child: cell(k)),
                        const SizedBox(width: 12),
                        Expanded(child: cell(k + 1)),
                      ],
                    ),
                  ),
                );
              },
            ),
            if (count > 0)
              Positioned(
                left: 20,
                right: 20,
                bottom: 96,
                child: Container(
                  padding: const EdgeInsets.fromLTRB(16, 10, 10, 10),
                  decoration: BoxDecoration(
                    color: RT.surface2,
                    borderRadius: BorderRadius.circular(22),
                    border: Border.all(color: RT.borderStrong),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          context.tr('explore.picked', {'n': count}),
                          style: rtText(
                            context,
                            size: 13,
                            weight: FontWeight.w700,
                          ),
                        ),
                      ),
                      SizedBox(
                        width: 150,
                        child: PrimaryButton(
                          label: context.tr('explore.buildRoutte'),
                          onTap: _build,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _header(
    BuildContext context,
    bool th,
    String city,
    List<String> tabs,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 6),
        Text(
          'ROUTTE',
          style: rtText(
            context,
            family: RTFont.logo,
            size: 22,
            weight: FontWeight.w700,
            latinOnly: true,
          ),
        ),
        const SizedBox(height: 4),
        Row(
          children: [
            Container(
              width: 6,
              height: 6,
              decoration: BoxDecoration(
                color: RT.accent,
                shape: BoxShape.circle,
              ),
            ),
            const SizedBox(width: 6),
            Text(
              context.tr('nav.explore'),
              style: rtText(
                context,
                size: 12,
                weight: FontWeight.w600,
                color: RT.accent,
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: RT.surface2,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: RT.border),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.place_outlined, size: 13, color: RT.accent),
                  const SizedBox(width: 5),
                  Text(
                    context.tr('explore.around', {'city': city}),
                    style: rtText(context, size: 11, weight: FontWeight.w600),
                  ),
                ],
              ),
            ),
            const Spacer(),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: RT.surface2,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: RT.border),
              ),
              child: Text(
                context.tr('explore.items', {'n': _shown.length}),
                style: rtText(
                  context,
                  family: RTFont.mono,
                  size: 11,
                  color: RT.mutedForeground,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        Container(
          height: 48,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: RT.borderStrong),
          ),
          child: Row(
            children: [
              Icon(Icons.search, size: 18, color: RT.mutedForeground),
              const SizedBox(width: 10),
              Expanded(
                child: TextField(
                  controller: _search,
                  onChanged: (v) => setState(() {
                    _q = v;
                    _visible = 12;
                  }),
                  style: rtText(context, size: 14),
                  cursorColor: RT.accent,
                  decoration: InputDecoration(
                    border: InputBorder.none,
                    isCollapsed: true,
                    hintText: context.tr('explore.search', {'city': city}),
                    hintStyle: rtText(
                      context,
                      size: 14,
                      color: RT.mutedForeground,
                    ),
                  ),
                ),
              ),
              if (_q.isNotEmpty)
                GestureDetector(
                  onTap: () => setState(() {
                    _search.clear();
                    _q = '';
                  }),
                  child: Icon(Icons.close, size: 16, color: RT.mutedForeground),
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        if (_all.length >= 24 && _q.isEmpty)
          Container(
            padding: const EdgeInsets.all(4),
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(
              color: RT.surface2,
              borderRadius: BorderRadius.circular(18),
            ),
            child: Row(
              children: [
                for (final t in tabs)
                  Expanded(
                    child: GestureDetector(
                      onTap: () => setState(() {
                        _tab = t;
                        _visible = 12;
                      }),
                      child: Container(
                        height: 40,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          gradient: _tab == t ? RT.gradientAccent : null,
                          borderRadius: BorderRadius.circular(14),
                        ),
                        child: Text(
                          context.tr('explore.tabs.$t'),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: rtText(
                            context,
                            size: 11,
                            weight: FontWeight.w700,
                            color: _tab == t
                                ? RT.accentForeground
                                : RT.mutedForeground,
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        if (_here != null)
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            clipBehavior: Clip.none,
            child: Row(
              children: [
                GlassChip(
                  label: _sort == 'nearest'
                      ? context.tr('explore.filters.sortNearest')
                      : context.tr('explore.filters.sortTrending'),
                  active: _sort == 'nearest',
                  icon: Icons.near_me_outlined,
                  onTap: () => setState(
                    () => _sort = _sort == 'nearest' ? 'local' : 'nearest',
                  ),
                ),
              ],
            ),
          ),
        const SizedBox(height: 16),
      ],
    );
  }

  Widget _empty(BuildContext context, String city) {
    if (_loading) {
      return Padding(
        padding: const EdgeInsets.only(top: 60),
        child: Center(child: CircularProgressIndicator(color: RT.accent)),
      );
    }
    if (_failed) {
      return Padding(
        padding: const EdgeInsets.only(top: 50),
        child: Column(
          children: [
            Text(
              context.tr('explore.loadFailed'),
              textAlign: TextAlign.center,
              style: rtText(context, size: 13, color: RT.mutedForeground),
            ),
            const SizedBox(height: 14),
            SoftButton(label: context.tr('common.retry'), onTap: _load),
          ],
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(top: 40),
      child: Column(
        children: [
          Text(
            _q.isNotEmpty
                ? context.tr('explore.noMatches', {'city': city})
                : context.tr('explore.emptyTitle', {'city': city}),
            textAlign: TextAlign.center,
            style: rtText(
              context,
              family: RTFont.display,
              size: 18,
              weight: FontWeight.w700,
              height: 1.3,
            ),
          ),
          if (_q.isEmpty) ...[
            const SizedBox(height: 8),
            Text(
              context.tr('explore.emptyBody', {
                'ready': _ready < 0 ? 0 : _ready,
              }),
              textAlign: TextAlign.center,
              style: rtText(
                context,
                size: 13,
                height: 1.5,
                color: RT.mutedForeground,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _Card extends StatelessWidget {
  const _Card({
    required this.stop,
    required this.picked,
    required this.distance,
    required this.onTap,
    required this.onPick,
  });
  final RStop stop;
  final bool picked;
  final String distance;
  final VoidCallback onTap, onPick;

  @override
  Widget build(BuildContext context) {
    final facts = stop.facts;
    final meta = [
      categoryLabel(context, stop.category),
      if (stop.story == null && facts?['area'] != null) '${facts!['area']}',
      if (distance.isNotEmpty) distance,
    ].where((e) => e.isNotEmpty).join(' · ');
    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: BoxDecoration(
          color: RT.card,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: picked ? RT.accent : RT.border),
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(aspectRatio: 1.35, child: StopPhoto(stop)),
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          stop.name,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: rtText(
                            context,
                            family: RTFont.display,
                            size: 15,
                            weight: FontWeight.w600,
                            height: 1.25,
                          ),
                        ),
                        if (meta.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 3),
                            child: Text(
                              meta,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: rtText(
                                context,
                                size: 11,
                                color: RT.mutedForeground,
                              ),
                            ),
                          ),
                        // Today's direction, on top of v1.0's card: the place's
                        // story (or an honest "no story yet"), never a guess.
                        Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: Text(
                            stop.story ?? context.tr('stop.noLocalStory'),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: stop.story != null
                                ? rtText(
                                    context,
                                    family: RTFont.serif,
                                    size: 12,
                                    style: FontStyle.italic,
                                    height: 1.35,
                                    color: RT.foreground.withValues(
                                      alpha: 0.85,
                                    ),
                                  )
                                : rtText(
                                    context,
                                    size: 10,
                                    color: RT.mutedForeground.withValues(
                                      alpha: 0.8,
                                    ),
                                  ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  Semantics(
                    button: true,
                    label: picked
                        ? context.tr('explore.removePick')
                        : context.tr('explore.addPick'),
                    excludeSemantics: true,
                    child: GestureDetector(
                      onTap: onPick,
                      behavior: HitTestBehavior.opaque,
                      child: SizedBox(
                        width: 40,
                        height: 40,
                        child: Center(
                          child: Container(
                            width: 30,
                            height: 30,
                            decoration: BoxDecoration(
                              color: picked ? RT.accent : Colors.transparent,
                              shape: BoxShape.circle,
                              border: Border.all(
                                color: picked ? RT.accent : RT.borderStrong,
                              ),
                            ),
                            child: Icon(
                              picked ? Icons.check : Icons.add,
                              size: 16,
                              color: picked
                                  ? RT.accentForeground
                                  : RT.foreground,
                            ),
                          ),
                        ),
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
}
