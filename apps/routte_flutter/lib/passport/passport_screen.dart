import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/labels.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';
import 'passport_api.dart';
import 'passport_qr.dart';

String _baht(int n) =>
    '฿${n.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (m) => ',')}';

/// The Passport tab: who you are on Routte, the QR you show on arrival, what
/// you have saved, the perks you can use here, and the stamps you have earned.
class PassportScreen extends StatefulWidget {
  const PassportScreen({super.key});
  @override
  State<PassportScreen> createState() => _PassportScreenState();
}

class _PassportScreenState extends State<PassportScreen> {
  bool _loading = true;
  String _name = '';
  bool _pro = false;
  int _saved = 0;
  List<Stamp> _stamps = [];
  List<Perk> _perks = [];
  Progress? _progress;
  bool _allPerks = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final u = Supabase.instance.client.auth.currentUser;
    if (u == null) {
      setState(() => _loading = false);
      return;
    }
    try {
      final tier = await getTier(u.id);
      final results = await Future.wait<Object?>([
        Supabase.instance.client
            .from('profiles')
            .select('display_name')
            .eq('user_id', u.id)
            .maybeSingle(),
        getStamps(u.id),
        getProgress(),
        getPerks('Chiang Mai'),
      ]);
      final prof = results[0] as Map<String, dynamic>?;
      final st = results[1] as ({List<Stamp> stamps, int saved});
      if (!mounted) return;
      setState(() {
        _pro = tier.pro;
        _name = chosenName(prof?['display_name'] as String?, u.email) ?? '';
        _stamps = st.stamps;
        _saved = st.saved;
        _progress = results[2] as Progress?;
        _perks = results[3] as List<Perk>;
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final th = I18nScope.of(context).lang == 'th';
    final prog = _progress;
    final perks = _allPerks ? _perks : _perks.take(4).toList();
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: _loading
            ? Center(child: CircularProgressIndicator(color: RT.accent))
            : RefreshIndicator(
                color: RT.accent,
                backgroundColor: RT.surface2,
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 110),
                  children: [
                    Text(
                      'ROUTTE',
                      style: rtText(
                        context,
                        family: RTFont.logo,
                        size: 18,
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
                          context.tr('passport.label'),
                          style: rtText(
                            context,
                            size: 10,
                            weight: FontWeight.w600,
                            color: RT.accent,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.all(20),
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [
                            RT.accent.withValues(alpha: 0.16),
                            RT.surface1,
                            RT.background,
                          ],
                          stops: const [0, 0.55, 1],
                        ),
                        borderRadius: BorderRadius.circular(26),
                        border: Border.all(
                          color: RT.accent.withValues(alpha: 0.22),
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            th
                                ? context.tr('passport.cardEyebrow')
                                : context
                                      .tr('passport.cardEyebrow')
                                      .toUpperCase(),
                            style: rtText(
                              context,
                              family: RTFont.mono,
                              size: 10,
                              weight: FontWeight.w700,
                              color: RT.accent,
                              letterSpacing: 2.4,
                            ),
                          ),
                          const SizedBox(height: 14),
                          Row(
                            children: [
                              Container(
                                width: 64,
                                height: 64,
                                alignment: Alignment.center,
                                decoration: BoxDecoration(
                                  color: RT.surface2,
                                  shape: BoxShape.circle,
                                  border: Border.all(
                                    color: RT.accent.withValues(alpha: 0.6),
                                    width: 2,
                                  ),
                                ),
                                child: Text(
                                  (_name.isEmpty ? 'RO' : _name)
                                      .trim()
                                      .characters
                                      .take(2)
                                      .toString()
                                      .toUpperCase(),
                                  style: rtText(
                                    context,
                                    family: RTFont.display,
                                    size: 20,
                                    weight: FontWeight.w700,
                                    color: RT.foreground.withValues(
                                      alpha: 0.85,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 16),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      _name.isEmpty
                                          ? context.tr('passport.addName')
                                          : _name,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: rtText(
                                        context,
                                        family: RTFont.display,
                                        size: 24,
                                        weight: FontWeight.w700,
                                        height: 1.25,
                                        color: _name.isEmpty
                                            ? RT.mutedForeground
                                            : null,
                                      ),
                                    ),
                                    const SizedBox(height: 6),
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 10,
                                        vertical: 5,
                                      ),
                                      decoration: BoxDecoration(
                                        color: RT.accent.withValues(alpha: 0.1),
                                        borderRadius: BorderRadius.circular(20),
                                        border: Border.all(
                                          color: RT.accent.withValues(
                                            alpha: 0.25,
                                          ),
                                        ),
                                      ),
                                      child: Text(
                                        _pro ? '🟠 Routte Pro' : '🟢 Routte',
                                        style: rtText(
                                          context,
                                          size: 12,
                                          weight: FontWeight.w600,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                          if (prog != null) ...[
                            const SizedBox(height: 16),
                            Row(
                              children: [
                                Text(
                                  'Lv ${prog.level}',
                                  style: rtText(
                                    context,
                                    family: RTFont.mono,
                                    size: 12,
                                    weight: FontWeight.w700,
                                    color: RT.accent,
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: ClipRRect(
                                    borderRadius: BorderRadius.circular(4),
                                    child: LinearProgressIndicator(
                                      minHeight: 5,
                                      value: prog.levelMax > prog.levelMin
                                          ? ((prog.xp - prog.levelMin) /
                                                    (prog.levelMax -
                                                        prog.levelMin))
                                                .clamp(0.0, 1.0)
                                          : 1,
                                      backgroundColor: RT.muted,
                                      color: RT.accent,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Text(
                                  '${prog.xp} XP',
                                  style: rtText(
                                    context,
                                    family: RTFont.mono,
                                    size: 11,
                                    color: RT.mutedForeground,
                                  ),
                                ),
                              ],
                            ),
                          ],
                          const SizedBox(height: 20),
                          PrimaryButton(
                            label: context.tr('passport.showMy'),
                            icon: Icons.qr_code_2,
                            onTap: () => showPassportQr(context),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: BoxDecoration(
                        gradient: LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [
                            RT.accent.withValues(alpha: 0.14),
                            RT.surface1,
                          ],
                        ),
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(
                          color: RT.accent.withValues(alpha: 0.25),
                        ),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Icon(
                                      Icons.trending_up,
                                      size: 13,
                                      color: RT.accent,
                                    ),
                                    const SizedBox(width: 6),
                                    Text(
                                      th
                                          ? context.tr('passport.savedWith')
                                          : context
                                                .tr('passport.savedWith')
                                                .toUpperCase(),
                                      style: rtText(
                                        context,
                                        family: RTFont.mono,
                                        size: 10,
                                        weight: FontWeight.w700,
                                        color: RT.accent,
                                        letterSpacing: 2,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Text(
                                  _baht(_saved),
                                  style: rtText(
                                    context,
                                    family: RTFont.display,
                                    size: 36,
                                    weight: FontWeight.w700,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                if (_saved == 0)
                                  Text(
                                    context.tr('passport.savedEmpty'),
                                    style: rtText(
                                      context,
                                      size: 12,
                                      color: RT.mutedForeground,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          Container(
                            width: 56,
                            height: 56,
                            decoration: BoxDecoration(
                              gradient: RT.gradientAccent,
                              borderRadius: BorderRadius.circular(16),
                              boxShadow: RT.glowAccent,
                            ),
                            child: Icon(
                              Icons.confirmation_number_outlined,
                              color: RT.accentForeground,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        _Stat(
                          '${_stamps.length}',
                          context.tr('passport.perksScanned', {
                            'count': _stamps.length,
                          }),
                        ),
                        const SizedBox(width: 8),
                        _Stat(
                          '${prog?.cities ?? 0}',
                          context.tr('passport.city', {
                            'count': prog?.cities ?? 0,
                          }),
                        ),
                      ],
                    ),
                    if (_perks.isNotEmpty) ...[
                      const SizedBox(height: 26),
                      _Title(context.tr('passport.perksTitle')),
                      const SizedBox(height: 4),
                      Text(
                        context.tr('passport.perksHint'),
                        style: rtText(
                          context,
                          size: 12,
                          color: RT.mutedForeground,
                        ),
                      ),
                      const SizedBox(height: 10),
                      for (final p in perks) _PerkRow(p),
                      if (_perks.length > 4)
                        Center(
                          child: TextButton(
                            onPressed: () =>
                                setState(() => _allPerks = !_allPerks),
                            child: Text(
                              _allPerks
                                  ? context.tr('passport.showLess')
                                  : context.tr('passport.showAllPerks', {
                                      'count': _perks.length,
                                    }),
                              style: rtText(
                                context,
                                size: 13,
                                weight: FontWeight.w700,
                                color: RT.accent,
                              ),
                            ),
                          ),
                        ),
                    ],
                    if (_stamps.isNotEmpty) ...[
                      const SizedBox(height: 22),
                      _Title(context.tr('passport.travelMap')),
                      const SizedBox(height: 10),
                      for (final s in _stamps.take(10)) _StampRow(s),
                    ],
                  ],
                ),
              ),
      ),
    );
  }
}

class _Title extends StatelessWidget {
  const _Title(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Text(
    I18nScope.of(context).lang == 'th' ? text : text.toUpperCase(),
    style: rtText(
      context,
      family: RTFont.mono,
      size: 10,
      weight: FontWeight.w700,
      color: RT.mutedForeground,
      letterSpacing: 2.4,
    ),
  );
}

class _Stat extends StatelessWidget {
  const _Stat(this.value, this.label);
  final String value, label;
  @override
  Widget build(BuildContext context) => Expanded(
    child: Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: RT.surface2,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: RT.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            value,
            style: rtText(
              context,
              family: RTFont.display,
              size: 22,
              weight: FontWeight.w700,
              color: RT.accent,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            style: rtText(context, size: 11, color: RT.mutedForeground),
          ),
        ],
      ),
    ),
  );
}

class _PerkRow extends StatelessWidget {
  const _PerkRow(this.p);
  final Perk p;
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 8),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: RT.card,
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: RT.border),
    ),
    child: Row(
      children: [
        Icon(Icons.confirmation_number_outlined, size: 20, color: RT.accent),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                p.poiName,
                style: rtText(
                  context,
                  family: RTFont.display,
                  size: 14,
                  weight: FontWeight.w600,
                ),
              ),
              Text(
                p.valueDesc.isNotEmpty
                    ? p.valueDesc
                    : (p.title ?? context.tr('passport.perkFallback')),
                style: rtText(context, size: 12, color: RT.accent),
              ),
            ],
          ),
        ),
        if (p.category != null)
          Text(
            categoryLabel(context, p.category),
            style: rtText(context, size: 10, color: RT.mutedForeground),
          ),
      ],
    ),
  );
}

class _StampRow extends StatelessWidget {
  const _StampRow(this.s);
  final Stamp s;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Row(
      children: [
        Container(
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            color: RT.accent.withValues(alpha: 0.12),
            shape: BoxShape.circle,
          ),
          child: Icon(Icons.verified_outlined, size: 18, color: RT.accent),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                s.venue,
                style: rtText(context, size: 14, weight: FontWeight.w600),
              ),
              Text(
                [
                  if (s.valueDesc != null) s.valueDesc!,
                  routeDateLabel(context, s.createdAt.toIso8601String()),
                ].join(' · '),
                style: rtText(context, size: 11, color: RT.mutedForeground),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}
