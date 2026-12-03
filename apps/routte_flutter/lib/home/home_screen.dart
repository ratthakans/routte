import 'dart:math' as math;

import 'package:flutter/services.dart';

import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import '../core/analytics.dart';
import '../core/features.dart';
import '../core/links.dart';
import '../core/ref.dart';
import '../core/site.dart';
import '../pass/pass_store.dart';
import '../pass/passes_screen.dart';
import '../route/generating_screen.dart';
import '../walk/walk_screen.dart';
import '../widgets/common.dart';
import 'account_sheet.dart';
import 'home_state.dart';

/// Home in the approved design, pass first: the Route Pass hero and the way
/// back to a pass already bought. With [Features.aiProduct] it also asks for a
/// day to make: time chips, photo cards for the feeling, glass chips for company
/// and transport, a field for their own words, and Walk. The traveller picks —
/// nothing here says "AI".
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, this.aiProduct = Features.aiProduct});
  final bool aiProduct;
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _Feeling {
  const _Feeling(this.id, this.img, this.icon);
  final String id, img;
  final IconData icon;
}

const _feelings = [
  _Feeling('local', 'stop-market', Icons.storefront_outlined),
  _Feeling('slow', 'stop-coffee', Icons.coffee_outlined),
  _Feeling('food', 'stop-food', Icons.restaurant_outlined),
  _Feeling('nature', 'act-trekking', Icons.terrain_outlined),
  _Feeling('night', 'pick-night', Icons.nightlight_outlined),
  _Feeling('surprise', 'stop-art', Icons.auto_awesome_outlined),
];
const _with = ['solo', 'couple', 'friends', 'family'];
const _modes = [
  ('walk', Icons.directions_walk),
  ('bike', Icons.pedal_bike),
  ('motorbike', Icons.two_wheeler),
  ('car', Icons.directions_car_outlined),
];

class _HomeScreenState extends State<HomeScreen> {
  HomeState? _s;
  List<SavedPass> _passes = const [];
  final _ask = TextEditingController();

  @override
  void initState() {
    super.initState();
    HomeState.load().then((s) {
      if (mounted) setState(() => _s = s);
    });
    _loadPasses();
  }

  Future<void> _loadPasses() async {
    final l = await PassStore.list();
    if (mounted) setState(() => _passes = l);
  }

  @override
  void dispose() {
    _ask.dispose();
    super.dispose();
  }

  Future<void> _myPass() async {
    if (_passes.length == 1) {
      openWallet(_passes.first.token);
      return;
    }
    await Navigator.of(context)
        .push(MaterialPageRoute(builder: (_) => const PassesScreen()));
    _loadPasses();
  }

  Future<void> _buy() async {
    Analytics.track('pass_buy_click', {
      'slug': Site.passSlug,
      'source': 'app_home',
    });
    await Site.open(Site.passSales(await PassRef.current()));
  }

  // A feeling is a one-off brief for this Routte (same table as FEELING_BRIEF
  // in useRouteStore); with none chosen the engine uses the member's own taste.
  static const _briefs = {
    'local': (['food', 'history'], 'local', null, null, 'hidden_gems'),
    'slow': (['relaxation', 'art'], 'slow', 1, null, null),
    'food': (['food'], 'hungry', null, null, null),
    'nature': (['nature'], 'fresh', null, null, null),
    'night': (['nightlife', 'food'], 'night', null, 'night', null),
    'surprise': (<String>[], 'surprise', null, null, 'hidden_gems'),
  };

  void _make([String? words]) {
    final s = _s;
    if (s == null) return;
    HapticFeedback.mediumImpact();
    final b = s.feeling == null ? null : _briefs[s.feeling];
    final h = DateTime.now().hour;
    final auto = h < 11
        ? 'morning'
        : h < 16
        ? 'afternoon'
        : h < 19
        ? 'evening'
        : 'night';
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => GeneratingScreen(
          request: GenRequest(
            city: s.city,
            transport: s.transport,
            interests: b?.$1 ?? const [],
            mood: b?.$2,
            energy: b?.$3 ?? 3,
            daypart: b?.$4 ?? auto,
            discovery: b?.$5,
            stops: s.stops,
            companions: s.social,
            brief: words,
          ),
        ),
      ),
    );
  }

  Future<void> _account() => showAccountSheet(context);

  Future<void> _pickCity() async {
    final s = _s!;
    final lang = I18nScope.of(context).lang;
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: RT.card,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: RT.border,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Text(
                context.tr('home.chooseLocation'),
                style: rtText(
                  context,
                  family: RTFont.display,
                  size: 16,
                  weight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 8),
              for (final c in HomeState.cities)
                GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: () {
                    s.setCity(c.$1);
                    Navigator.pop(ctx);
                  },
                  child: Container(
                    height: 52,
                    alignment: Alignment.centerLeft,
                    child: Row(
                      children: [
                        Icon(
                          Icons.place_outlined,
                          size: 18,
                          color: s.city == c.$1
                              ? RT.accent
                              : RT.mutedForeground,
                        ),
                        const SizedBox(width: 10),
                        Text(
                          HomeState.label(c.$1, lang),
                          style: rtText(
                            context,
                            size: 15,
                            weight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = _s;
    if (s == null) return const Scaffold(body: SizedBox.shrink());
    final lang = I18nScope.of(context).lang;
    final th = lang == 'th';
    return ListenableBuilder(
      listenable: s,
      builder: (context, _) {
        final city = s.cityName(lang);
        // With nothing below the pass strip, the hero takes more of the screen.
        final screenH = MediaQuery.sizeOf(context).height;
        final heroH = widget.aiProduct
            ? math.min(screenH * 0.5, 420.0)
            : math.min(screenH * 0.62, 560.0);
        return Scaffold(
          body: SafeArea(
            bottom: false,
            child: ListView(
              padding: const EdgeInsets.only(bottom: 48),
              children: [
                // Header
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 14, 12, 0),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'ROUTTE',
                              style: rtText(
                                context,
                                family: RTFont.logo,
                                size: 18,
                                weight: FontWeight.w500,
                                letterSpacing: 1.1,
                                latinOnly: true,
                              ),
                            ),
                            const SizedBox(height: 3),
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
                                Flexible(
                                  child: Text(
                                    context.tr('home.tagline'),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: rtText(
                                      context,
                                      size: 11,
                                      color: RT.mutedForeground,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      _IconBtn(
                        icon: Icons.person_outline,
                        label: context.tr('home.account'),
                        onTap: _account,
                      ),
                      if (widget.aiProduct) ...[
                        const SizedBox(width: 4),
                        _WalkPill(
                          label: context.tr('home.walkShort'),
                          onTap: () => Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => const WalkScreen(),
                            ),
                          ),
                        ),
                      ] else
                        const SizedBox(width: 8),
                    ],
                  ),
                ),
                // Pass hero — the Route Pass is what Routte sells first.
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                  child: SizedBox(
                    height: heroH,
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(28),
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          Image.asset(
                            'assets/images/hero-old-town.jpg',
                            fit: BoxFit.cover,
                          ),
                          DecoratedBox(
                            decoration: BoxDecoration(
                              gradient: LinearGradient(
                                begin: Alignment.bottomCenter,
                                end: Alignment.topCenter,
                                colors: [
                                  RT.background,
                                  RT.background.withValues(alpha: 0.75),
                                  RT.background.withValues(alpha: 0.1),
                                ],
                                stops: const [0, 0.55, 1],
                              ),
                            ),
                          ),
                          Positioned(
                            left: 20,
                            right: 20,
                            bottom: 20,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  th
                                      ? context.tr('home.passEyebrow')
                                      : context
                                            .tr('home.passEyebrow')
                                            .toUpperCase(),
                                  style: rtText(
                                    context,
                                    size: 10,
                                    weight: FontWeight.w700,
                                    color: RT.accent,
                                    letterSpacing: th ? 0 : 2.4,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  context.tr('home.passTitle'),
                                  style: rtText(
                                    context,
                                    family: RTFont.display,
                                    size: 34,
                                    weight: FontWeight.w700,
                                    height: 1.05,
                                    latinOnly: true,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  context.tr('home.passLine'),
                                  style: rtText(
                                    context,
                                    size: 14,
                                    color: RT.foreground.withValues(
                                      alpha: 0.85,
                                    ),
                                    height: 1.45,
                                  ),
                                ),
                                const SizedBox(height: 16),
                                PrimaryButton(
                                  label: context.tr('home.buyPass'),
                                  icon: Icons.confirmation_number_outlined,
                                  expand: false,
                                  height: 48,
                                  onTap: _buy,
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  context.tr('home.buyNote'),
                                  style: rtText(
                                    context,
                                    size: 12,
                                    color: RT.mutedForeground,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

                // My pass
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                  child: _PassStrip(
                    title: _passes.isEmpty
                        ? context.tr('home.myPassNone')
                        : _passes.length == 1
                        ? context.tr('home.myPassOne')
                        : context.tr('home.myPass'),
                    sub: _passes.isEmpty
                        ? context.tr('home.myPassNoneSub')
                        : _passes.length == 1
                        ? _passes.first.title(lang)
                        : context.tr('home.myPassMany', {'n': _passes.length}),
                    onTap: _myPass,
                  ),
                ),

                if (widget.aiProduct) ...[
                  // Make a day for today (kept, secondary)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 28, 20, 0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Eyebrow(context.tr('home.orMake')),
                        const SizedBox(height: 10),
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: RT.card,
                            borderRadius: BorderRadius.circular(24),
                            border: Border.all(color: RT.border),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                context.tr('home.question'),
                                style: rtText(
                                  context,
                                  family: RTFont.display,
                                  size: 20,
                                  weight: FontWeight.w700,
                                  height: 1.2,
                                ),
                              ),
                              const SizedBox(height: 12),
                              GestureDetector(
                                onTap: _pickCity,
                                behavior: HitTestBehavior.opaque,
                                child: SizedBox(
                                  height: 44,
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Icon(
                                        Icons.place,
                                        size: 16,
                                        color: RT.accent,
                                      ),
                                      const SizedBox(width: 6),
                                      Text(
                                        city,
                                        style: rtText(
                                          context,
                                          size: 14,
                                          weight: FontWeight.w600,
                                        ),
                                      ),
                                      Icon(
                                        Icons.chevron_right,
                                        size: 16,
                                        color: RT.foreground.withValues(
                                          alpha: 0.6,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                              Wrap(
                                spacing: 6,
                                runSpacing: 6,
                                children: [
                                  for (final k in const [
                                    'short',
                                    'half',
                                    'full',
                                  ])
                                    GlassChip(
                                      label: context.tr('home.time.$k'),
                                      active: s.time == k,
                                      onTap: () => s.setTime(k),
                                    ),
                                ],
                              ),
                              const SizedBox(height: 14),
                              PrimaryButton(
                                label: context.tr('home.makeMyRoutte'),
                                icon: Icons.explore_outlined,
                                expand: false,
                                height: 48,
                                onTap: () => _make(),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                context.tr('home.makeSub', {
                                  'count': s.stops,
                                  'city': city,
                                }),
                                style: rtText(
                                  context,
                                  size: 12,
                                  color: RT.mutedForeground,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),

                  // Feeling cards
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 24, 20, 0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Eyebrow(
                          context.tr('home.imFeeling'),
                          trailing: context.tr('home.optional'),
                        ),
                        const SizedBox(height: 10),
                        GridView.count(
                          crossAxisCount: 3,
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          mainAxisSpacing: 8,
                          crossAxisSpacing: 8,
                          childAspectRatio: 4 / 5,
                          children: [
                            for (final f in _feelings)
                              _FeelingCard(
                                label: context.tr('home.feeling.${f.id}'),
                                img: 'assets/images/${f.img}.webp',
                                icon: f.icon,
                                on: s.feeling == f.id,
                                onTap: () => s.setFeeling(
                                  s.feeling == f.id ? null : f.id,
                                ),
                              ),
                          ],
                        ),
                        const SizedBox(height: 22),
                        Eyebrow(context.tr('home.imWith')),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            for (final k in _with)
                              GlassChip(
                                label: context.tr('home.with.$k'),
                                icon: k == 'friends' || k == 'family'
                                    ? Icons.group_outlined
                                    : null,
                                active: s.social == k,
                                onTap: () =>
                                    s.setSocial(s.social == k ? null : k),
                              ),
                          ],
                        ),
                        const SizedBox(height: 22),
                        Eyebrow(context.tr('home.goBy')),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            for (final m in _modes)
                              GlassChip(
                                label: context.tr('profile.transports.${m.$1}'),
                                icon: m.$2,
                                active: s.transport == m.$1,
                                onTap: () => s.setTransport(m.$1),
                              ),
                          ],
                        ),
                        const SizedBox(height: 24),
                        Glass(
                          radius: 18,
                          padding: const EdgeInsets.only(left: 16, right: 6),
                          child: SizedBox(
                            height: 56,
                            child: Row(
                              children: [
                                Expanded(
                                  child: TextField(
                                    controller: _ask,
                                    maxLength: 300,
                                    cursorColor: RT.accent,
                                    onChanged: (_) => setState(() {}),
                                    onSubmitted: (v) => v.trim().isEmpty
                                        ? null
                                        : _make(v.trim()),
                                    style: rtText(context, size: 14),
                                    decoration: InputDecoration(
                                      border: InputBorder.none,
                                      counterText: '',
                                      hintText: context.tr(
                                        'home.askPlaceholder',
                                      ),
                                      hintStyle: rtText(
                                        context,
                                        size: 14,
                                        color: RT.mutedForeground,
                                      ),
                                    ),
                                  ),
                                ),
                                Semantics(
                                  button: true,
                                  label: context.tr('common.send'),
                                  child: GestureDetector(
                                    onTap: _ask.text.trim().isEmpty
                                        ? null
                                        : () => _make(_ask.text.trim()),
                                    child: Opacity(
                                      opacity: _ask.text.trim().isEmpty
                                          ? 0.4
                                          : 1,
                                      child: Container(
                                        width: 44,
                                        height: 44,
                                        decoration: BoxDecoration(
                                          gradient: RT.gradientAccent,
                                          borderRadius: BorderRadius.circular(
                                            14,
                                          ),
                                        ),
                                        child: Icon(
                                          Icons.send_rounded,
                                          size: 18,
                                          color: RT.accentForeground,
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }
}

class _FeelingCard extends StatelessWidget {
  const _FeelingCard({
    required this.label,
    required this.img,
    required this.icon,
    required this.on,
    required this.onTap,
  });
  final String label, img;
  final IconData icon;
  final bool on;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: on,
      label: label,
      excludeSemantics: true,
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(16),
            border: Border.all(
              color: on ? RT.accent : RT.border,
              width: on ? 1.5 : 1,
            ),
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(15),
            child: Stack(
              fit: StackFit.expand,
              children: [
                Image.asset(img, fit: BoxFit.cover, cacheWidth: 400),
                DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.bottomCenter,
                      end: Alignment.topCenter,
                      colors: [
                        RT.background,
                        RT.background.withValues(alpha: 0.4),
                        Colors.transparent,
                      ],
                      stops: const [0, 0.45, 1],
                    ),
                  ),
                ),
                Positioned(
                  top: 8,
                  left: 8,
                  right: 8,
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Container(
                        width: 28,
                        height: 28,
                        decoration: BoxDecoration(
                          gradient: on ? RT.gradientAccent : null,
                          color: on
                              ? null
                              : RT.background.withValues(alpha: 0.6),
                          borderRadius: BorderRadius.circular(8),
                          border: on
                              ? null
                              : Border.all(
                                  color: RT.border.withValues(alpha: 0.5),
                                ),
                        ),
                        child: Icon(
                          icon,
                          size: 15,
                          color: on ? RT.accentForeground : RT.foreground,
                        ),
                      ),
                      if (on)
                        Container(
                          width: 20,
                          height: 20,
                          decoration: BoxDecoration(
                            color: RT.accent,
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            Icons.check,
                            size: 13,
                            color: RT.accentForeground,
                          ),
                        ),
                    ],
                  ),
                ),
                Positioned(
                  left: 10,
                  right: 8,
                  bottom: 8,
                  child: Text(
                    label,
                    style: rtText(
                      context,
                      family: RTFont.display,
                      size: 13,
                      weight: FontWeight.w700,
                      height: 1.2,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _WalkPill extends StatelessWidget {
  const _WalkPill({required this.label, required this.onTap});
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: label,
    excludeSemantics: true,
    child: GestureDetector(
      onTap: onTap,
      child: Container(
        height: 44,
        padding: const EdgeInsets.symmetric(horizontal: 16),
        decoration: BoxDecoration(
          color: RT.accent.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(22),
          border: Border.all(color: RT.accent.withValues(alpha: 0.4)),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.navigation_outlined, size: 16, color: RT.accent),
            const SizedBox(width: 6),
            Text(
              label,
              style: rtText(
                context,
                size: 12,
                weight: FontWeight.w700,
                color: RT.accent,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _IconBtn extends StatelessWidget {
  const _IconBtn({
    required this.icon,
    required this.label,
    required this.onTap,
  });
  final IconData icon;
  final String label;
  final VoidCallback onTap;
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
        child: Icon(
          icon,
          size: 22,
          color: RT.foreground.withValues(alpha: 0.85),
        ),
      ),
    ),
  );
}

class _PassStrip extends StatelessWidget {
  const _PassStrip({
    required this.title,
    required this.sub,
    required this.onTap,
  });
  final String title, sub;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: title,
    excludeSemantics: true,
    child: GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Container(
        constraints: const BoxConstraints(minHeight: 60),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          color: RT.coralLight,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: RT.accent.withValues(alpha: 0.3)),
        ),
        child: Row(
          children: [
            Icon(
              Icons.confirmation_number_outlined,
              size: 22,
              color: RT.accent,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    title,
                    style: rtText(context, size: 14, weight: FontWeight.w700),
                  ),
                  if (sub.isNotEmpty)
                    Text(
                      sub,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: rtText(
                        context,
                        size: 12,
                        color: RT.mutedForeground,
                      ),
                    ),
                ],
              ),
            ),
            Icon(Icons.arrow_forward, size: 18, color: RT.accent),
          ],
        ),
      ),
    ),
  );
}
