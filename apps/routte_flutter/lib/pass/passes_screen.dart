import 'package:material_ui/material_ui.dart';

import '../core/links.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import 'pass_api.dart';
import 'pass_store.dart';
import 'support_line.dart';
import 'wallet_screen.dart' show fmtDate;

/// Every pass the traveller can open: the ones bought with the account's email
/// (`my_passes()`), merged with the ones this device has opened from a link.
/// Signed out or offline, the device's own list is shown.
class PassesScreen extends StatefulWidget {
  const PassesScreen({super.key});
  @override
  State<PassesScreen> createState() => _PassesScreenState();
}

class _PassesScreenState extends State<PassesScreen> {
  List<SavedPass>? _passes;
  bool _accountReached = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final local = await PassStore.list();
    if (mounted) setState(() => _passes = local);
    final remote = await PassApi.myPasses();
    if (!mounted) return;
    if (remote == null) {
      setState(() => _accountReached = false);
      return;
    }
    // The account's rows win on status and dates; the device keeps its own.
    final byToken = {for (final s in local) s.token: s};
    for (final r in remote) {
      final cur = byToken[r.token];
      byToken[r.token] = cur == null ? r : cur.merge(r);
      await PassStore.remember(r);
    }
    setState(() {
      _accountReached = true;
      _passes = byToken.values.toList();
    });
  }

  @override
  Widget build(BuildContext context) {
    final lang = I18nScope.of(context).lang;
    final passes = _passes;
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 40),
          children: [
            Row(
              children: [
                GestureDetector(
                  onTap: () => Navigator.of(context).maybePop(),
                  behavior: HitTestBehavior.opaque,
                  child: SizedBox(
                    width: 44,
                    height: 44,
                    child: Icon(
                      Icons.arrow_back_ios_new,
                      size: 18,
                      color: RT.foreground,
                    ),
                  ),
                ),
                Text(
                  'ROUTTE',
                  style: rtText(
                    context,
                    family: RTFont.logo,
                    size: 16,
                    weight: FontWeight.w500,
                    letterSpacing: 1.1,
                    latinOnly: true,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            Text(
              context.tr('passes.title'),
              style: rtText(
                context,
                family: RTFont.display,
                size: 30,
                weight: FontWeight.w700,
                height: 1.1,
              ),
            ),
            const SizedBox(height: 16),
            if (passes == null)
              Padding(
                padding: const EdgeInsets.only(top: 48),
                child: Center(
                  child: CircularProgressIndicator(color: RT.accent),
                ),
              )
            else if (passes.isEmpty)
              _Empty()
            else ...[
              for (final p in passes)
                Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: _PassCard(
                    pass: p,
                    lang: lang,
                    onOpen: () => openWallet(p.token),
                    onRemove: p.fromAccount
                        ? null
                        : () async {
                            await PassStore.remove(p.token);
                            _load();
                          },
                  ),
                ),
            ],
            if (passes != null && !_accountReached)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  context.tr('passes.offlineList'),
                  textAlign: TextAlign.center,
                  style: rtText(context, size: 12, color: RT.mutedForeground),
                ),
              ),
            const SizedBox(height: 12),
            const SupportLine(subject: 'Route Pass'),
          ],
        ),
      ),
    );
  }
}

class _Empty extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(
      color: RT.card,
      borderRadius: BorderRadius.circular(20),
      border: Border.all(color: RT.border),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(Icons.confirmation_number_outlined, color: RT.accent, size: 26),
        const SizedBox(height: 12),
        Text(
          context.tr('passes.empty'),
          style: rtText(
            context,
            family: RTFont.display,
            size: 18,
            weight: FontWeight.w700,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          context.tr('passes.emptyBody'),
          style: rtText(
            context,
            size: 14,
            color: RT.mutedForeground,
            height: 1.5,
          ),
        ),
      ],
    ),
  );
}

class _PassCard extends StatelessWidget {
  const _PassCard({
    required this.pass,
    required this.lang,
    required this.onOpen,
    this.onRemove,
  });
  final SavedPass pass;
  final String lang;
  final VoidCallback onOpen;
  final VoidCallback? onRemove;

  @override
  Widget build(BuildContext context) {
    final status = pass.status;
    final live = status == null || status == 'paid';
    final title = pass.title(lang);
    final details = [
      if (pass.stopsRedeemed != null && (pass.stopsTotal ?? 0) > 0)
        context.tr('pass.wallet.progress', {
          'done': pass.stopsRedeemed,
          'total': pass.stopsTotal,
        }),
      if (pass.ref != null) context.tr('pass.wallet.ref', {'ref': pass.ref}),
    ].join('\n');
    return Semantics(
      button: true,
      label: title.isEmpty ? context.tr('home.myPass') : title,
      child: GestureDetector(
        onTap: onOpen,
        behavior: HitTestBehavior.opaque,
        child: Container(
          constraints: const BoxConstraints(minHeight: 72),
          padding: const EdgeInsets.fromLTRB(16, 12, 6, 12),
          decoration: BoxDecoration(
            color: RT.card,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(
              color: live ? RT.accent.withValues(alpha: 0.35) : RT.border,
            ),
          ),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  gradient: live ? RT.gradientAccent : null,
                  color: live ? null : RT.surface2,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(
                  Icons.confirmation_number_outlined,
                  size: 20,
                  color: live ? RT.accentForeground : RT.mutedForeground,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title.isEmpty ? context.tr('home.myPass') : title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: rtText(
                        context,
                        family: RTFont.display,
                        size: 15,
                        weight: FontWeight.w700,
                        height: 1.2,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      [
                        if (status != null) context.tr('passes.status.$status'),
                        if (pass.expiresAt != null)
                          context.tr('passes.until', {
                            'date': fmtDate(pass.expiresAt!, lang),
                          }),
                      ].join(' · '),
                      style: rtText(
                        context,
                        size: 12,
                        color: RT.mutedForeground,
                      ),
                    ),
                    if (details.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        details,
                        style: rtText(
                          context,
                          size: 12,
                          color: RT.mutedForeground,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (onRemove != null)
                Semantics(
                  button: true,
                  label: context.tr('passes.remove'),
                  child: GestureDetector(
                    onTap: onRemove,
                    behavior: HitTestBehavior.opaque,
                    child: SizedBox(
                      width: 44,
                      height: 44,
                      child: Icon(
                        Icons.close,
                        size: 18,
                        color: RT.mutedForeground,
                      ),
                    ),
                  ),
                )
              else
                Icon(Icons.chevron_right, color: RT.mutedForeground),
              const SizedBox(width: 4),
            ],
          ),
        ),
      ),
    );
  }
}
