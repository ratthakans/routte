import 'package:material_ui/material_ui.dart';

import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';

/// Where Routte Mode and Walk Mode meet: the choice is made here, at the
/// moment of going.
Future<void> showStartSheet(
  BuildContext context, {
  String? current,
  required void Function(String mode) onMode,
  required VoidCallback onWalkMode,
}) {
  const modes = [
    ('walk', Icons.directions_walk),
    ('bike', Icons.pedal_bike),
    ('motorbike', Icons.two_wheeler),
    ('car', Icons.directions_car_outlined),
  ];
  return showModalBottomSheet<void>(
    context: context,
    backgroundColor: RT.card,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
    ),
    builder: (ctx) {
      final th = I18nScope.of(ctx).lang == 'th';
      return SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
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
                th
                    ? ctx.tr('startMode.eyebrow')
                    : ctx.tr('startMode.eyebrow').toUpperCase(),
                style: rtText(
                  ctx,
                  family: RTFont.mono,
                  size: 10,
                  weight: FontWeight.w700,
                  color: RT.accent,
                  letterSpacing: 2.4,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                ctx.tr('startMode.title'),
                style: rtText(
                  ctx,
                  family: RTFont.display,
                  size: 18,
                  weight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  for (final (id, icon) in modes)
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 4),
                        child: GestureDetector(
                          onTap: () {
                            Navigator.pop(ctx);
                            onMode(id);
                          },
                          child: Container(
                            height: 80,
                            decoration: BoxDecoration(
                              color: current == id
                                  ? RT.accent.withValues(alpha: 0.1)
                                  : RT.surface2,
                              borderRadius: BorderRadius.circular(18),
                              border: Border.all(
                                color: current == id ? RT.accent : RT.border,
                              ),
                            ),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(icon, size: 22, color: RT.accent),
                                const SizedBox(height: 6),
                                Text(
                                  ctx.tr('profile.transports.$id'),
                                  style: rtText(
                                    ctx,
                                    size: 11,
                                    weight: FontWeight.w700,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                ctx.tr('startMode.routteModeSub'),
                style: rtText(ctx, size: 11, color: RT.mutedForeground),
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(child: Container(height: 1, color: RT.border)),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12),
                    child: Text(
                      th
                          ? ctx.tr('startMode.or')
                          : ctx.tr('startMode.or').toUpperCase(),
                      style: rtText(
                        ctx,
                        family: RTFont.mono,
                        size: 10,
                        color: RT.mutedForeground,
                        letterSpacing: 2,
                      ),
                    ),
                  ),
                  Expanded(child: Container(height: 1, color: RT.border)),
                ],
              ),
              const SizedBox(height: 14),
              GestureDetector(
                onTap: () {
                  Navigator.pop(ctx);
                  onWalkMode();
                },
                child: Container(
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
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              ctx.tr('walk.title'),
                              style: rtText(
                                ctx,
                                family: RTFont.display,
                                size: 14,
                                weight: FontWeight.w700,
                              ),
                            ),
                            Text(
                              ctx.tr('startMode.walkModeSub'),
                              style: rtText(
                                ctx,
                                size: 11,
                                color: RT.mutedForeground,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Icon(
                        Icons.arrow_forward,
                        size: 18,
                        color: RT.mutedForeground,
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      );
    },
  );
}
