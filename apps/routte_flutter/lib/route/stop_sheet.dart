import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/labels.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';
import '../widgets/stop_photo.dart';
import 'route_api.dart';
import 'route_models.dart';
import 'route_widgets.dart';

/// A stop in full: the story from the people there, why Routte picked it, what
/// to order or do, and the way there. Facts only when no local has told the
/// story yet — never invented prose.
Future<void> showStopSheet(
  BuildContext context,
  RStop stop, {
  VoidCallback? onRemove,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: RT.card,
    showDragHandle: false,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
    ),
    builder: (ctx) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.86,
      maxChildSize: 0.95,
      minChildSize: 0.5,
      builder: (_, ctrl) =>
          _StopSheet(stop: stop, controller: ctrl, onRemove: onRemove),
    ),
  );
}

class _StopSheet extends StatelessWidget {
  const _StopSheet({
    required this.stop,
    required this.controller,
    this.onRemove,
  });
  final RStop stop;
  final ScrollController controller;
  final VoidCallback? onRemove;

  @override
  Widget build(BuildContext context) {
    final crowdNow = stop.live
        .map((l) => l['kind'])
        .where((k) => k == 'busy' || k == 'quiet')
        .firstOrNull;
    final told = switch (stop.storySource) {
      'merchant' => 'stop.toldByOwner',
      'curator' => 'stop.toldByRoutte',
      'community' => 'stop.toldByCommunity',
      _ => null,
    };
    final facts = stop.facts;
    return ListView(
      controller: controller,
      padding: EdgeInsets.zero,
      children: [
        Stack(
          children: [
            ClipRRect(
              borderRadius: const BorderRadius.vertical(
                top: Radius.circular(28),
              ),
              child: SizedBox(
                height: 220,
                width: double.infinity,
                child: StopPhoto(stop),
              ),
            ),
            Positioned(
              top: 12,
              right: 12,
              child: GestureDetector(
                onTap: () => Navigator.of(context).pop(),
                child: Semantics(
                  button: true,
                  label: context.tr('stop.close'),
                  child: Container(
                    width: 44,
                    height: 44,
                    alignment: Alignment.center,
                    child: Container(
                      width: 34,
                      height: 34,
                      decoration: BoxDecoration(
                        color: RT.background.withValues(alpha: 0.7),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(Icons.close, size: 18),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 28),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (stop.time.isNotEmpty)
                    Text(
                      stop.time,
                      style: rtText(
                        context,
                        family: RTFont.mono,
                        size: 12,
                        weight: FontWeight.w700,
                      ),
                    ),
                  TypeChip(stop),
                  OpenFlags(stop),
                  LiveChips(stop, withNote: true),
                ],
              ),
              const SizedBox(height: 8),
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
              if (stop.category.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Text(
                    categoryLabel(context, stop.category),
                    style: rtText(context, size: 12, color: RT.mutedForeground),
                  ),
                ),
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: PrimaryButton(
                      label: context.tr('stop.navigate'),
                      onTap: () => navigateTo(
                        lat: stop.lat,
                        lng: stop.lng,
                        label: stop.name,
                      ),
                    ),
                  ),
                ],
              ),
              if (stop.why != null) ...[
                const SizedBox(height: 18),
                WhyLine(why: stop.why),
              ],
              const SizedBox(height: 18),
              if (stop.story != null) ...[
                _Block(
                  title: context.tr('stop.storyTitle'),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        stop.story!,
                        style: rtText(
                          context,
                          family: RTFont.serif,
                          size: 16,
                          style: FontStyle.italic,
                          height: 1.45,
                        ),
                      ),
                      if (stop.hostName != null || told != null) ...[
                        const SizedBox(height: 8),
                        Text(
                          [
                            if (stop.hostName != null)
                              '— ${stop.hostName}${stop.hostRole != null ? ', ${stop.hostRole}' : ''}',
                            if (told != null) context.tr(told),
                          ].join(' · '),
                          style: rtText(
                            context,
                            size: 11,
                            color: RT.mutedForeground,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ] else
                _Block(
                  title: context.tr('stop.noLocalStory'),
                  child: Text(
                    context.tr('stop.noStoryYet'),
                    style: rtText(
                      context,
                      size: 12,
                      height: 1.5,
                      color: RT.mutedForeground,
                    ),
                  ),
                ),
              for (final (k, v) in [
                ('stop.bestMoment', stop.bestMoment),
                ('stop.orderThis', stop.orderThis),
                ('stop.insiderTip', stop.insiderTip),
                ('stop.avoidWhen', stop.avoidWhen),
              ])
                if (v != null) _Line(context.tr(k), v),
              if (stop.confirmedBy != null && stop.confirmedBy! > 0)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(
                    context.tr('stop.confirmedBy', {'count': stop.confirmedBy}),
                    style: rtText(
                      context,
                      size: 11,
                      color: RT.accent,
                      weight: FontWeight.w600,
                    ),
                  ),
                ),
              if (stop.story == null && facts != null) ...[
                const SizedBox(height: 12),
                _Block(
                  title: context.tr('stop.hours'),
                  child: Column(
                    children: [
                      if (facts['area'] != null)
                        _Fact(context.tr('stop.factArea'), '${facts['area']}'),
                      if (facts['hoursToday'] != null || facts['hours'] != null)
                        _Fact(
                          context.tr('stop.factHoursToday'),
                          '${facts['hoursToday'] ?? facts['hours']}',
                        ),
                      if (facts['category'] != null)
                        _Fact(
                          context.tr('stop.factCategory'),
                          categoryLabel(context, '${facts['category']}'),
                        ),
                      if (facts['priceLevel'] != null)
                        _Fact(
                          context.tr('stop.factPrice'),
                          '${facts['priceLevel']}',
                        ),
                    ],
                  ),
                ),
              ],
              if (stop.dwellMinutes != null || crowdNow != null)
                Padding(
                  padding: const EdgeInsets.only(top: 14),
                  child: Row(
                    children: [
                      if (stop.dwellMinutes != null)
                        Expanded(
                          child: _Tile(
                            '~${stop.dwellMinutes} ${context.tr('common.min')}',
                            context.tr('stop.dwell'),
                          ),
                        ),
                      if (crowdNow != null) ...[
                        const SizedBox(width: 8),
                        Expanded(
                          child: _Tile(
                            context.tr('live.$crowdNow'),
                            context.tr('stop.crowd'),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              if (stop.affiliateUrl != null) ...[
                const SizedBox(height: 14),
                SoftButton(
                  label: stop.affiliateLabel ?? context.tr('stop.bookDefault'),
                  onTap: () => launchUrl(
                    Uri.parse(stop.affiliateUrl!),
                    mode: LaunchMode.externalApplication,
                  ),
                ),
              ],
              if (onRemove != null) ...[
                const SizedBox(height: 10),
                Center(
                  child: TextButton(
                    onPressed: () {
                      Navigator.of(context).pop();
                      onRemove!();
                    },
                    child: Text(
                      context.tr('common.remove'),
                      style: rtText(
                        context,
                        size: 13,
                        color: RT.mutedForeground,
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }
}

class _Block extends StatelessWidget {
  const _Block({required this.title, required this.child});
  final String title;
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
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
          I18nScope.of(context).lang == 'th' ? title : title.toUpperCase(),
          style: rtText(
            context,
            family: RTFont.mono,
            size: 10,
            weight: FontWeight.w700,
            color: RT.accent,
            letterSpacing: 1.8,
          ),
        ),
        const SizedBox(height: 8),
        child,
      ],
    ),
  );
}

class _Line extends StatelessWidget {
  const _Line(this.label, this.text);
  final String label, text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 12),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          I18nScope.of(context).lang == 'th' ? label : label.toUpperCase(),
          style: rtText(
            context,
            family: RTFont.mono,
            size: 10,
            weight: FontWeight.w700,
            color: RT.mutedForeground,
            letterSpacing: 1.6,
          ),
        ),
        const SizedBox(height: 3),
        Text(text, style: rtText(context, size: 13, height: 1.45)),
      ],
    ),
  );
}

class _Fact extends StatelessWidget {
  const _Fact(this.k, this.v);
  final String k, v;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 3),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 110,
          child: Text(
            k,
            style: rtText(context, size: 12, color: RT.mutedForeground),
          ),
        ),
        Expanded(child: Text(v, style: rtText(context, size: 12))),
      ],
    ),
  );
}

class _Tile extends StatelessWidget {
  const _Tile(this.value, this.label);
  final String value, label;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 12),
    decoration: BoxDecoration(
      color: RT.surface2,
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: RT.border),
    ),
    child: Column(
      children: [
        Text(
          value,
          style: rtText(
            context,
            family: RTFont.display,
            size: 15,
            weight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          label,
          style: rtText(context, size: 10, color: RT.mutedForeground),
        ),
      ],
    ),
  );
}
