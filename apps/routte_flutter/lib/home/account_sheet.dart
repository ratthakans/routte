import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/push.dart';
import '../core/site.dart';
import '../i18n/i18n.dart';
import '../pass/pass_store.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';

/// Terms · Privacy as two small links — used here and on sign-in.
class LegalLinks extends StatelessWidget {
  const LegalLinks({super.key, this.center = false});
  final bool center;

  @override
  Widget build(BuildContext context) {
    Widget link(String label, Uri u) => Semantics(
      link: true,
      label: label,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => Site.open(u),
        child: SizedBox(
          height: 44,
          child: Center(
            child: Text(
              label,
              style: rtText(
                context,
                size: 13,
                weight: FontWeight.w600,
                color: RT.accent,
              ),
            ),
          ),
        ),
      ),
    );
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        link(context.tr('pass.sales.terms'), Site.terms),
        const SizedBox(width: 20),
        link(context.tr('pass.sales.privacy'), Site.privacy),
      ],
    );
  }
}

/// Account: language, Terms and Privacy, sign out, and delete account
/// (App Review 5.1.1(v): an app that makes accounts must let you delete one).
Future<void> showAccountSheet(BuildContext context) {
  final i18n = I18nScope.of(context);
  return showModalBottomSheet<void>(
    context: context,
    backgroundColor: RT.card,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
    ),
    builder: (ctx) => _AccountSheet(i18n: i18n),
  );
}

class _AccountSheet extends StatefulWidget {
  const _AccountSheet({required this.i18n});
  final I18n i18n;
  @override
  State<_AccountSheet> createState() => _AccountSheetState();
}

class _AccountSheetState extends State<_AccountSheet> {
  bool _deleting = false;
  bool _failed = false;
  PushStatus _push = PushStatus.unsupported;
  bool _pushBusy = false;
  bool _pushFailed = false;

  @override
  void initState() {
    super.initState();
    Push.status().then((s) {
      if (mounted) setState(() => _push = s);
    });
  }

  /// Allowed by iOS but not saved to the account: offer the same button again.
  PushStatus get _shownPush => _pushFailed ? PushStatus.notAsked : _push;

  Future<void> _notifications() async {
    if (_push == PushStatus.off) {
      await Site.open(Uri.parse('app-settings:'));
      return;
    }
    setState(() {
      _pushBusy = true;
      _pushFailed = false;
    });
    final ok = await Push.enable();
    final s = await Push.status();
    if (mounted) {
      setState(() {
        _pushBusy = false;
        _pushFailed = !ok && s != PushStatus.off;
        _push = s;
      });
    }
  }

  Future<void> _delete() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: RT.card,
        title: Text(
          context.tr('account.deleteTitle'),
          style: rtText(
            ctx,
            family: RTFont.display,
            size: 18,
            weight: FontWeight.w700,
          ),
        ),
        content: Text(
          context.tr('profile.deleteConfirm'),
          style: rtText(ctx, size: 14, height: 1.5),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(
              context.tr('account.cancel'),
              style: rtText(ctx, size: 14, weight: FontWeight.w600),
            ),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(
              context.tr('account.deleteCta'),
              style: rtText(
                ctx,
                size: 14,
                weight: FontWeight.w700,
                color: RT.destructive,
              ),
            ),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() {
      _deleting = true;
      _failed = false;
    });
    final auth = Supabase.instance.client.auth;
    try {
      await Supabase.instance.client.rpc('delete_account');
      await PassStore.clearAll();
      try {
        await auth.signOut();
      } catch (_) {
        await auth.signOut(scope: SignOutScope.local);
      }
      if (mounted) Navigator.of(context).pop();
    } catch (_) {
      if (mounted) {
        setState(() {
          _deleting = false;
          _failed = true;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final i18n = widget.i18n;
    return SafeArea(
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
                    Navigator.pop(context);
                  },
                ),
                const SizedBox(width: 8),
                GlassChip(
                  label: 'EN',
                  active: i18n.lang == 'en',
                  onTap: () {
                    i18n.setLang('en');
                    Navigator.pop(context);
                  },
                ),
              ],
            ),
            const SizedBox(height: 4),
            const LegalLinks(),
            if (_push != PushStatus.unsupported) ...[
              const SizedBox(height: 8),
              SoftButton(
                label: context.tr(switch (_shownPush) {
                  PushStatus.on => 'push.on',
                  PushStatus.off => 'push.off',
                  _ => 'push.enable',
                }),
                icon: _shownPush == PushStatus.on
                    ? Icons.notifications_active
                    : Icons.notifications_none,
                onTap: _pushBusy || _shownPush == PushStatus.on
                    ? null
                    : _notifications,
              ),
              if (_pushFailed)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(
                    context.tr('push.failed'),
                    style: rtText(context, size: 13, color: RT.destructive),
                  ),
                ),
            ],
            const SizedBox(height: 8),
            SoftButton(
              label: context.tr('profile.signOut'),
              icon: Icons.logout,
              onTap: _deleting
                  ? null
                  : () async {
                      Navigator.pop(context);
                      await Push.unregister();
                      await Supabase.instance.client.auth.signOut();
                    },
            ),
            const SizedBox(height: 4),
            if (_failed)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  context.tr('profile.deleteFailed'),
                  style: rtText(context, size: 13, color: RT.destructive),
                ),
              ),
            Semantics(
              button: true,
              label: context.tr('profile.deleteAccount'),
              excludeSemantics: true,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: _deleting ? null : _delete,
                child: SizedBox(
                  height: 48,
                  child: Center(
                    child: Text(
                      _deleting
                          ? context.tr('profile.deleting')
                          : context.tr('profile.deleteAccount'),
                      style: rtText(
                        context,
                        size: 14,
                        weight: FontWeight.w600,
                        color: RT.destructive,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
