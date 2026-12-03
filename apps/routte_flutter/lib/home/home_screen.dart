import 'dart:math' as math;

import 'package:flutter/services.dart';

import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/links.dart';
import '../i18n/i18n.dart';
import '../pass/pass_api.dart';
import '../route/generating_screen.dart';
import '../walk/walk_screen.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';
import 'home_state.dart';

/// Home in the approved design: a hero with the question, the one button and
/// the time chips; photo cards for the feeling; glass chips for company and
/// transport; a field for their own words. The traveller picks — nothing here
/// says "AI".
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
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
  int? _left; // free Routtes left this month (null = unknown / Pro)
  String? _walletToken;
  final _ask = TextEditingController();

  @override
  void initState() {
    super.initState();
    HomeState.load().then((s) {
      if (mounted) setState(() => _s = s);
    });
    PassApi.lastToken().then((t) {
      if (mounted) setState(() => _walletToken = t);
    });
    _loadAllowance();
  }

  Future<void> _loadAllowance() async {
    try {
      final data = await Supabase.instance.client.rpc('my_routte_allowance');
      if (data is Map && data['left'] is num && mounted) {
        setState(() => _left = (data['left'] as num).toInt());
      }
    } catch (_) {
      /* shown when known */
    }
  }

  @override
  void dispose() {
    _ask.dispose();
    super.dispose();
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
    // When this month's free Routtes are spent the server answers free_limit
    // and Generating shows the wall; no need to second-guess it here.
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

  Future<void> _account() async {
    final i18n = I18nScope.of(context);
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
                context.tr('home.account'),
                style: rtText(
                  context,
                  family: RTFont.display,
                  size: 16,
                  weight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                Supabase.instance.client.auth.currentUser?.email ?? '',
                style: rtText(context, size: 13, color: RT.mutedForeground),
              ),
              const SizedBox(height: 16),
              Row(
                children: [
                  GlassChip(
                    label: 'ไทย',
                    active: i18n.lang == 'th',
                    onTap: () {
                      i18n.setLang('th');
                      Navigator.pop(ctx);
                    },
                  ),
                  const SizedBox(width: 8),
                  GlassChip(
                    label: 'EN',
                    active: i18n.lang == 'en',
                    onTap: () {
                      i18n.setLang('en');
                      Navigator.pop(ctx);
                    },
                  ),
                ],
              ),
              const SizedBox(height: 16),
              SoftButton(
                label: context.tr('profile.signOut'),
                icon: Icons.logout,
                onTap: () async {
                  Navigator.pop(ctx);
                  await Supabase.instance.client.auth.signOut();
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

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
                          lang == 'th' ? c.$2 : c.$1.split(',').first,
                          style: rtText(
                            context,
                            size: 15,
                            weight: FontWeight.w600,
                          ),
                        ),
                        if (!c.$3)
                          Padding(
                            padding: const EdgeInsets.only(left: 8),
                            child: Text(
                              '· ${context.tr('cities.soon')}',
                              style: rtText(
                                context,
                                size: 12,
                                color: RT.mutedForeground,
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
        final outOfFree = _left == 0;
        final heroH = math.min(MediaQuery.sizeOf(context).height * 0.58, 460.0);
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
                      const SizedBox(width: 4),
                      _WalkPill(
                        label: context.tr('home.walkShort'),
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute(builder: (_) => const WalkScreen()),
                        ),
                      ),
                    ],
                  ),
                ),
                if (_walletToken != null)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                    child: _PassStrip(
                      label: context.tr('home.openPass'),
                      onTap: () => openWallet(_walletToken!),
                    ),
                  ),

                // Hero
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
                            'assets/images/hero-home-new.webp',
                            fit: BoxFit.cover,
                          ),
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
                                stops: const [0, 0.5, 1],
                              ),
                            ),
                          ),
                          Positioned(
                            top: 8,
                            left: 8,
                            right: 16,
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                GestureDetector(
                                  onTap: _pickCity,
                                  behavior: HitTestBehavior.opaque,
                                  child: SizedBox(
                                    height: 44,
                                    child: Center(
                                      child: Glass(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 10,
                                          vertical: 7,
                                        ),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Icon(
                                              Icons.place,
                                              size: 14,
                                              color: RT.accent,
                                            ),
                                            const SizedBox(width: 6),
                                            ConstrainedBox(
                                              constraints: const BoxConstraints(
                                                maxWidth: 150,
                                              ),
                                              child: Text(
                                                city,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: rtText(
                                                  context,
                                                  size: 12,
                                                  weight: FontWeight.w600,
                                                ),
                                              ),
                                            ),
                                            Icon(
                                              Icons.chevron_right,
                                              size: 14,
                                              color: RT.foreground.withValues(
                                                alpha: 0.6,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                                if (_left != null)
                                  Glass(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 5,
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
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
                                          outOfFree
                                              ? context.tr('home.freeUsedUp')
                                              : context.tr('home.freeLeft', {
                                                  'n': _left,
                                                }),
                                          style: rtText(
                                            context,
                                            size: 11,
                                            color: RT.foreground.withValues(
                                              alpha: 0.9,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                              ],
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
                                      ? '$city · ${context.tr('common.today')}'
                                      : '$city · ${context.tr('common.today')}'
                                            .toUpperCase(),
                                  style: rtText(
                                    context,
                                    size: 10,
                                    weight: FontWeight.w700,
                                    color: RT.accent,
                                    letterSpacing: 2.4,
                                  ),
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  context.tr('home.questionA'),
                                  style: rtText(
                                    context,
                                    family: RTFont.display,
                                    size: th ? 34 : 38,
                                    weight: FontWeight.w700,
                                    height: 1.05,
                                  ),
                                ),
                                Text(
                                  context.tr('home.questionB'),
                                  style: rtText(
                                    context,
                                    family: RTFont.serif,
                                    size: th ? 34 : 40,
                                    weight: th
                                        ? FontWeight.w700
                                        : FontWeight.w400,
                                    style: FontStyle.italic,
                                    color: th ? RT.accent : RT.foreground,
                                    height: 1.05,
                                  ),
                                ),
                                const SizedBox(height: 16),
                                PrimaryButton(
                                  label: outOfFree
                                      ? context.tr('home.outOfFreeCta')
                                      : context.tr('home.makeMyRoutte'),
                                  icon: outOfFree
                                      ? Icons.workspace_premium
                                      : Icons.explore_outlined,
                                  expand: false,
                                  height: 48,
                                  onTap: () => _make(),
                                ),
                                const SizedBox(height: 12),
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
                              onTap: () =>
                                  s.setFeeling(s.feeling == f.id ? null : f.id),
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
                                  onSubmitted: (v) =>
                                      v.trim().isEmpty ? null : _make(v.trim()),
                                  style: rtText(context, size: 14),
                                  decoration: InputDecoration(
                                    border: InputBorder.none,
                                    counterText: '',
                                    hintText: context.tr('home.askPlaceholder'),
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
                                    opacity: _ask.text.trim().isEmpty ? 0.4 : 1,
                                    child: Container(
                                      width: 44,
                                      height: 44,
                                      decoration: BoxDecoration(
                                        gradient: RT.gradientAccent,
                                        borderRadius: BorderRadius.circular(14),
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
  const _PassStrip({required this.label, required this.onTap});
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => GestureDetector(
    onTap: onTap,
    child: Container(
      constraints: const BoxConstraints(minHeight: 48),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: RT.coralLight,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: RT.accent.withValues(alpha: 0.3)),
      ),
      child: Row(
        children: [
          Icon(Icons.confirmation_number_outlined, size: 18, color: RT.accent),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              label,
              style: rtText(context, size: 13, weight: FontWeight.w600),
            ),
          ),
          Icon(Icons.arrow_forward, size: 16, color: RT.accent),
        ],
      ),
    ),
  );
}
