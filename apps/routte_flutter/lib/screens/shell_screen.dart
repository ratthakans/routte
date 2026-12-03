import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/config.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';

/// A0 shell: proves tokens, bundled fonts, TH/EN strings from the shared JSON
/// and the Supabase client. Replaced by sign-in + Home in A1.
class ShellScreen extends StatelessWidget {
  const ShellScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final i18n = I18nScope.of(context);
    final th = i18n.lang == 'th';
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 40),
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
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
                    const SizedBox(height: 2),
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
                          context.tr('home.tagline'),
                          style: rtText(
                            context,
                            size: 11,
                            color: RT.mutedForeground,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                _LangToggle(i18n: i18n),
              ],
            ),
            const SizedBox(height: 28),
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
                weight: th ? FontWeight.w700 : FontWeight.w400,
                style: FontStyle.italic,
                color: th ? RT.accent : RT.foreground,
                height: 1.05,
              ),
            ),
            const SizedBox(height: 18),
            Align(
              alignment: Alignment.centerLeft,
              child: Container(
                height: 48,
                padding: const EdgeInsets.symmetric(horizontal: 20),
                decoration: BoxDecoration(
                  gradient: RT.gradientAccent,
                  borderRadius: BorderRadius.circular(24),
                  boxShadow: RT.glowAccent,
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      context.tr('home.makeMyRoutte'),
                      style: rtText(
                        context,
                        family: RTFont.display,
                        size: 15,
                        weight: FontWeight.w700,
                        color: RT.accentForeground,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 28),
            Text(
              context.tr('home.imFeeling').toUpperCase(),
              style: rtText(
                context,
                family: RTFont.mono,
                size: 10,
                weight: FontWeight.w700,
                color: RT.mutedForeground,
                letterSpacing: 2.4,
              ),
            ),
            const SizedBox(height: 10),
            for (final k in [
              'local',
              'slow',
              'food',
              'nature',
              'night',
              'surprise',
            ])
              Text(
                context.tr('home.feeling.$k'),
                style: rtText(context, size: 16, weight: FontWeight.w600),
              ),
            const SizedBox(height: 28),
            // Weight ladder: every Anuphan weight must look different.
            for (final w in FontWeight.values)
              Text(
                th
                    ? 'ผู้สูงอายุเดินเที่ยวเมืองเก่า'
                    : 'Slow morning in the Old City',
                style: rtText(
                  context,
                  size: 17,
                  weight: w,
                  color: RT.foreground.withValues(alpha: 0.9),
                ),
              ),
            const SizedBox(height: 28),
            Text(
              _supabaseStatus(),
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
    );
  }

  String _supabaseStatus() {
    if (!Config.hasSupabase) {
      return 'supabase: not configured (no SUPABASE_PUBLISHABLE_KEY)';
    }
    final user = Supabase.instance.client.auth.currentUser;
    return 'supabase: ${Config.supabaseUrl.replaceFirst('https://', '')} · ${user == null ? 'signed out' : 'signed in'}';
  }
}

class _LangToggle extends StatelessWidget {
  const _LangToggle({required this.i18n});
  final I18n i18n;

  @override
  Widget build(BuildContext context) {
    Widget seg(String code, String label) {
      final on = i18n.lang == code;
      return GestureDetector(
        onTap: () => i18n.setLang(code),
        behavior: HitTestBehavior.opaque,
        child: Container(
          constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
          alignment: Alignment.center,
          padding: const EdgeInsets.symmetric(horizontal: 6),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            decoration: BoxDecoration(
              gradient: on ? RT.gradientAccent : null,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Text(
              label,
              style: rtText(
                context,
                size: 12,
                weight: FontWeight.w700,
                color: on ? RT.accentForeground : RT.foreground,
              ),
            ),
          ),
        ),
      );
    }

    return Container(
      decoration: BoxDecoration(
        color: RT.surface2,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: RT.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [seg('th', 'ไทย'), seg('en', 'EN')],
      ),
    );
  }
}
