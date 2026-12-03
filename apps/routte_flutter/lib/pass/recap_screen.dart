
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/analytics.dart';
import '../core/ref.dart';
import '../core/share.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';
import 'pass_api.dart';
import 'recap_image.dart';
import 'wallet_screen.dart' show fmtDate;

/// Preview of the Recap Card, and Share. The share text carries the route's
/// public page with the traveller's `?ref`, as on the web.
class RecapScreen extends StatefulWidget {
  const RecapScreen({super.key, required this.wallet});
  final PassWallet wallet;
  @override
  State<RecapScreen> createState() => _RecapScreenState();
}

class _RecapScreenState extends State<RecapScreen> {
  Uint8List? _png;
  bool _failed = false;
  bool _sharing = false;
  String? _drawnFor;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final lang = I18nScope.of(context).lang;
    if (_drawnFor != lang) {
      _drawnFor = lang;
      _draw(lang);
    }
  }

  Future<void> _draw(String lang) async {
    final w = widget.wallet;
    final hasVibe = w.vibe.isNotEmpty;
    final labels = RecapLabels(
      vibe: hasVibe ? context.tr('pass.vibe.${w.vibe}.name') : w.title,
      tagline: hasVibe ? context.tr('pass.vibe.${w.vibe}.tagline') : '',
      stamp: context.tr('pass.recap.stamp'),
      dateLine: context.tr('pass.recap.dateLine', {
        'date': fmtDate(DateTime.now(), lang),
        'place': '${w.area}, ${w.city}',
      }),
      site: context.tr('pass.recap.site'),
    );
    try {
      final b = await renderRecap(w, labels);
      if (mounted && _drawnFor == lang) setState(() => _png = b);
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    }
  }

  Future<void> _share(BuildContext button) async {
    final png = _png;
    if (png == null || _sharing) return;
    final w = widget.wallet;
    final lang = I18nScope.of(context).lang;
    final title = context.tr('pass.recap.shareTitle', {'area': w.area});
    setState(() => _sharing = true);
    HapticFeedback.mediumImpact();
    try {
      final url = PassRef.routeUrl(lang, w.slug, await PassRef.current());
      if (!button.mounted) return;
      final sent = await Sharer.png(
        button,
        png,
        filename: 'routte-recap.png',
        text: '$title $url',
      );
      if (sent) Analytics.track('pass_recap_shared');
    } catch (_) {
      if (mounted) setState(() => _failed = true);
    } finally {
      if (mounted) setState(() => _sharing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 16),
          child: Column(
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          context.tr('pass.recap.title'),
                          style: rtText(
                            context,
                            family: RTFont.display,
                            size: 22,
                            weight: FontWeight.w700,
                          ),
                        ),
                        Text(
                          context.tr('pass.recap.sub'),
                          style: rtText(
                            context,
                            size: 13,
                            color: RT.mutedForeground,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Semantics(
                    button: true,
                    label: context.tr('pass.common.close'),
                    child: GestureDetector(
                      onTap: () => Navigator.of(context).maybePop(),
                      behavior: HitTestBehavior.opaque,
                      child: SizedBox(
                        width: 44,
                        height: 44,
                        child: Icon(Icons.close, color: RT.foreground),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Expanded(
                child: Center(
                  child: _png != null
                      ? ClipRRect(
                          borderRadius: BorderRadius.circular(24),
                          child: Image.memory(
                            _png!,
                            fit: BoxFit.contain,
                            semanticLabel: context.tr('pass.recap.title'),
                          ),
                        )
                      : _failed
                      ? Text(
                          context.tr('pass.recap.failed'),
                          style: rtText(context, color: RT.mutedForeground),
                        )
                      : CircularProgressIndicator(color: RT.accent),
                ),
              ),
              const SizedBox(height: 14),
              Builder(
                builder: (b) => PrimaryButton(
                  label: context.tr('pass.recap.share'),
                  icon: Icons.ios_share,
                  height: 56,
                  busy: _sharing,
                  onTap: () => _share(b),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
