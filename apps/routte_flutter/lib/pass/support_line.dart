import 'package:material_ui/material_ui.dart';

import '../core/site.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';

/// "Need a hand? hello@routte.to" — shown where a redeem or a wallet fails, so
/// a guest standing at a counter is never left with only an error.
class SupportLine extends StatelessWidget {
  const SupportLine({super.key, this.subject});
  final String? subject;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: context.tr('support.line', {'email': Site.support}),
    excludeSemantics: true,
    child: GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => Site.mailSupport(subject),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 44),
        child: Center(
          child: Text.rich(
            TextSpan(
              style: rtText(context, size: 13, color: RT.mutedForeground),
              children: [
                TextSpan(text: '${context.tr('support.help')} '),
                TextSpan(
                  text: Site.support,
                  style: rtText(
                    context,
                    size: 13,
                    weight: FontWeight.w600,
                    color: RT.accent,
                  ),
                ),
              ],
            ),
            textAlign: TextAlign.center,
          ),
        ),
      ),
    ),
  );
}
