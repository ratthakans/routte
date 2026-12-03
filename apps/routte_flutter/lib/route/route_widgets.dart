import 'package:material_ui/material_ui.dart';

import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import 'route_models.dart';

/// A pulsing placeholder that holds the space the writing is going to take.
class Skeleton extends StatefulWidget {
  const Skeleton({super.key, required this.width, required this.height});
  final double width, height;
  @override
  State<Skeleton> createState() => _SkeletonState();
}

class _SkeletonState extends State<Skeleton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
  )..repeat(reverse: true);
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _c,
    builder: (_, _) => Container(
      width: widget.width,
      height: widget.height,
      decoration: BoxDecoration(
        color: Color.lerp(RT.surface2, RT.surface3, _c.value),
        borderRadius: BorderRadius.circular(widget.height / 2),
      ),
    ),
  );
}

/// "Why Routte picked this" — the one line that makes a stop a recommendation
/// rather than a search result.
class WhyLine extends StatelessWidget {
  const WhyLine({super.key, this.why, this.writing = false});
  final String? why;
  final bool writing;
  @override
  Widget build(BuildContext context) {
    if (why == null && !writing) return const SizedBox.shrink();
    return Container(
      padding: const EdgeInsets.only(left: 10),
      decoration: BoxDecoration(
        border: Border(
          left: BorderSide(color: RT.accent.withValues(alpha: 0.6), width: 2),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            I18nScope.of(context).lang == 'th'
                ? context.tr('route.whyPicked')
                : context.tr('route.whyPicked').toUpperCase(),
            style: rtText(
              context,
              family: RTFont.mono,
              size: 9,
              weight: FontWeight.w700,
              color: RT.accent,
              letterSpacing: 1.6,
            ),
          ),
          const SizedBox(height: 3),
          why != null
              ? Text(
                  why!,
                  style: rtText(
                    context,
                    size: 12,
                    height: 1.4,
                    color: RT.foreground.withValues(alpha: 0.9),
                  ),
                )
              : const Padding(
                  padding: EdgeInsets.only(top: 3),
                  child: Skeleton(width: 190, height: 10),
                ),
        ],
      ),
    );
  }
}

class _Tag extends StatelessWidget {
  const _Tag(this.text, this.fg, this.bg, this.border);
  final String text;
  final Color fg, bg, border;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
    decoration: BoxDecoration(
      color: bg,
      borderRadius: BorderRadius.circular(99),
      border: Border.all(color: border),
    ),
    child: Text(
      I18nScope.of(context).lang == 'th' ? text : text.toUpperCase(),
      style: rtText(
        context,
        size: 9,
        weight: FontWeight.w700,
        color: fg,
        letterSpacing: 0.9,
      ),
    ),
  );
}

/// Venue / landmark chip — the one place a stop's type is shown.
class TypeChip extends StatelessWidget {
  const TypeChip(this.stop, {super.key});
  final RStop stop;
  @override
  Widget build(BuildContext context) {
    final c = stop.commercial ? RT.accent : RT.activity;
    return _Tag(
      context.tr(stop.commercial ? 'stop.typeCommercial' : 'stop.typeLandmark'),
      c,
      c.withValues(alpha: 0.15),
      c.withValues(alpha: 0.3),
    );
  }
}

const _amber = Color(0xFFF59E0B);
const _green = Color(0xFF10B981);

/// What a venue told Routte in the last few hours (live.* keys).
class LiveChips extends StatelessWidget {
  const LiveChips(this.stop, {super.key, this.withNote = false});
  final RStop stop;
  final bool withNote;
  @override
  Widget build(BuildContext context) {
    const tones = {
      'special': null,
      'live_music': null,
      'quiet': _green,
      'busy': _amber,
      'closing_early': _amber,
      'sold_out': 'red',
    };
    final chips = <Widget>[];
    for (final l in stop.live) {
      final k = l['kind'];
      if (k is! String || !tones.containsKey(k)) continue;
      final tone = tones[k];
      final c = tone == null
          ? RT.accent
          : tone == 'red'
          ? RT.destructive
          : tone as Color;
      final note = withNote && l['note'] is String ? ' · ${l['note']}' : '';
      chips.add(
        _Tag(
          '${context.tr('live.$k')}$note',
          c,
          c.withValues(alpha: 0.15),
          c.withValues(alpha: 0.4),
        ),
      );
    }
    if (chips.isEmpty) return const SizedBox.shrink();
    return Wrap(spacing: 4, runSpacing: 4, children: chips);
  }
}

/// "Closes in 20m" / "Closed" flags.
class OpenFlags extends StatelessWidget {
  const OpenFlags(this.stop, {super.key});
  final RStop stop;
  @override
  Widget build(BuildContext context) {
    final m = stop.closesInMin;
    return Wrap(
      spacing: 4,
      runSpacing: 4,
      children: [
        if (m != null && m > 0 && m < 60)
          _Tag(
            context.tr('route.closesIn', {'min': m}),
            _amber,
            _amber.withValues(alpha: 0.15),
            _amber.withValues(alpha: 0.4),
          ),
        if (stop.openNow == false)
          _Tag(
            context.tr('route.closed'),
            RT.destructive,
            RT.destructive.withValues(alpha: 0.15),
            RT.destructive.withValues(alpha: 0.4),
          ),
      ],
    );
  }
}
