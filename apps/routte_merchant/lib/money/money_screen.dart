import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import '../core/format.dart';
import '../owner/owner_access.dart';
import '../owner/owner_gate.dart';
import '../today/pass_models.dart';
import 'money_models.dart';
import 'money_source.dart';
import 'payout_account_screen.dart';

const _historyDays = 14;

class _Data {
  const _Data(this.statements, this.days, this.labels, this.account);
  final List<Statement> statements;
  final List<DayTotal> days;
  final Map<String, StopLabel> labels;
  final PayoutAccount? account;
}

/// Redemptions by Bangkok day, newest first; voided ones don't count.
List<DayTotal> totalsByDay(List<PassRedemption> rows) {
  final m = <DateTime, List<PassRedemption>>{};
  for (final r in rows.where((r) => !r.voided)) {
    m.putIfAbsent(bangkokDay(r.redeemedAt), () => []).add(r);
  }
  final out = m.entries
      .map((e) => DayTotal(day: e.key, count: e.value.length, satang: e.value.fold(0, (n, r) => n + r.merchantBudgetSatang)))
      .toList()
    ..sort((a, b) => b.day.compareTo(a.day));
  return out;
}

/// Money — where the venue is paid, what was redeemed by day, and the
/// bi-weekly statements (earnings per stop, minus any adjustments). No tax
/// lines: see money_models.dart.
class MoneyScreen extends StatefulWidget {
  const MoneyScreen({super.key, required this.poiId, required this.venueName, required this.source, this.onOpenSettings, this.now, this.owner});
  final String poiId;
  final String venueName;
  final MoneySource source;
  final VoidCallback? onOpenSettings;
  final DateTime Function()? now;

  /// When a PIN is set and not entered, the server withholds bank details.
  final OwnerAccess? owner;

  @override
  State<MoneyScreen> createState() => _MoneyScreenState();
}

class _MoneyScreenState extends State<MoneyScreen> with WidgetsBindingObserver {
  _Data? _data;
  bool _loading = true;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    if (s == AppLifecycleState.resumed) _load();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _failed = false; });
    final today = bangkokDay((widget.now ?? DateTime.now)());
    try {
      final r = await Future.wait([
        widget.source.lines(widget.poiId),
        widget.source.history(widget.poiId, today.subtract(const Duration(days: _historyDays - 1)), today),
        widget.source.stopLabels(widget.poiId),
        widget.source.account(widget.poiId),
      ]);
      if (!mounted) return;
      setState(() {
        _data = _Data(
          buildStatements(r[0] as List<PayoutLine>),
          totalsByDay(r[1] as List<PassRedemption>),
          r[2] as Map<String, StopLabel>,
          r[3] as PayoutAccount?,
        );
        _loading = false;
      });
    } catch (_) {
      // Never an empty list that looks like "nothing earned".
      if (mounted) setState(() { _failed = true; _loading = false; });
    }
  }

  /// Opened with Face ID: bank details still want the PIN (the server's rule).
  Future<void> _enterPin() async {
    final owner = widget.owner!;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(ctx.tr('owner.bankNeedsPin')),
        content: PinEntry(access: owner, onUnlocked: () => Navigator.of(ctx).pop()),
      ),
    );
    if (mounted && !owner.serverLocked) _load();
  }

  Future<void> _editAccount() async {
    final saved = await Navigator.of(context).push<bool>(MaterialPageRoute<bool>(
      builder: (_) => PayoutAccountScreen(poiId: widget.poiId, source: widget.source, current: _data?.account),
    ));
    if (saved == true) _load();
  }

  @override
  Widget build(BuildContext context) {
    final lang = I18nScope.of(context).lang;
    final d = _data;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
            physics: const AlwaysScrollableScrollPhysics(),
            children: [
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(context.tr('money.title'), style: rtText(context, family: RTFont.display, size: 24, weight: FontWeight.w700)),
                        Text(widget.venueName, maxLines: 1, overflow: TextOverflow.ellipsis, style: rtText(context, size: 15, color: RT.mutedForeground)),
                      ],
                    ),
                  ),
                  if (widget.onOpenSettings != null)
                    IconButton(tooltip: context.tr('settings.title'), onPressed: widget.onOpenSettings, icon: const Icon(Icons.settings_outlined), constraints: const BoxConstraints(minWidth: 48, minHeight: 48)),
                ],
              ),
              const SizedBox(height: 16),
              if (_failed) ...[
                _Notice(message: context.tr('money.loadError'), onRetry: _load),
                const SizedBox(height: 12),
              ],
              if (d == null && _loading)
                const Padding(padding: EdgeInsets.only(top: 80), child: Center(child: CircularProgressIndicator()))
              else if (d != null) ...[
                if (widget.owner?.serverLocked ?? false)
                  Material(
                    color: RT.surface2,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: RT.border)),
                    child: ListTile(
                      onTap: _enterPin,
                      minTileHeight: 72,
                      leading: const Icon(Icons.lock_outline),
                      title: Text(context.tr('owner.bankHidden'), style: rtText(context, size: 16, weight: FontWeight.w700)),
                      subtitle: Text(context.tr('owner.bankNeedsPin'), style: rtText(context, size: 13, color: RT.mutedForeground)),
                      trailing: const Icon(Icons.chevron_right),
                    ),
                  )
                else
                  _AccountCard(account: d.account, onTap: _editAccount),
                const SizedBox(height: 20),
                _Section(context.tr('money.byDay', {'days': _historyDays})),
                if (d.days.isEmpty)
                  _Empty(context.tr('money.noRedemptions'))
                else
                  _Panel(children: [
                    for (final day in d.days)
                      _Row(
                        left: formatDay(day.day, lang),
                        middle: context.tr('money.redemptions', {'count': day.count}),
                        right: formatBaht(day.satang),
                      ),
                  ]),
                const SizedBox(height: 20),
                _Section(context.tr('money.statements')),
                if (d.statements.isEmpty)
                  _Empty(context.tr('money.noStatements'))
                else
                  for (final s in d.statements) _StatementCard(s: s, labels: d.labels, lang: lang),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _AccountCard extends StatelessWidget {
  const _AccountCard({required this.account, required this.onTap});
  final PayoutAccount? account;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final a = account;
    return Material(
      color: RT.surface2,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: a == null ? RT.accent : RT.border)),
      child: ListTile(
        onTap: onTap,
        minTileHeight: 72,
        leading: Icon(Icons.account_balance_outlined, color: a == null ? RT.accent : RT.foreground),
        title: Text(a == null ? context.tr('money.addAccount') : '${a.bank} · ${a.maskedNo}', style: rtText(context, size: 16, weight: FontWeight.w700)),
        subtitle: Text(a == null ? context.tr('money.addAccountSub') : a.accountName, style: rtText(context, size: 13, color: RT.mutedForeground)),
        trailing: const Icon(Icons.chevron_right),
      ),
    );
  }
}

class _StatementCard extends StatelessWidget {
  const _StatementCard({required this.s, required this.labels, required this.lang});
  final Statement s;
  final Map<String, StopLabel> labels;
  final String lang;

  @override
  Widget build(BuildContext context) {
    final title = s.periodStart != null && s.periodEnd != null
        ? formatRange(s.periodStart!, s.periodEnd!, lang)
        : context.tr('money.statementAdded', {'date': formatDay(bangkokDay(s.addedAt), lang)});
    final status = switch (s.status) {
      'paid' => context.tr('money.paid', {'date': s.paidAt == null ? '' : formatDay(bangkokDay(s.paidAt!), lang)}),
      'locked' => context.tr('money.approved'),
      'draft' => context.tr('money.preparing'),
      _ => null,
    };
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: _Panel(
        children: [
          Row(
            children: [
              Expanded(child: Text(title, style: rtText(context, size: 16, weight: FontWeight.w700))),
              if (status != null)
                Text(status, style: rtText(context, size: 13, weight: FontWeight.w700, color: s.status == 'paid' ? const Color(0xFF34D399) : const Color(0xFFFBBF24))),
            ],
          ),
          const SizedBox(height: 8),
          for (final e in s.earnings)
            _Row(
              left: labels[e.stopId]?.menu(lang) ?? context.tr('money.passStop'),
              middle: '${e.count} × ${formatBaht(e.unitSatang)}',
              right: formatBaht(e.totalSatang),
            ),
          for (final c in s.clawbacks)
            _Row(
              left: context.tr('money.adjustment'),
              middle: labels[c.stopId]?.menu(lang) ?? '',
              right: formatBaht(c.amountSatang),
              color: const Color(0xFFF87171),
            ),
          Divider(color: RT.borderStrong, height: 20),
          Row(
            children: [
              Expanded(child: Text(context.tr('money.net', {'count': s.redemptions}), style: rtText(context, size: 15, weight: FontWeight.w700))),
              Text(formatBaht(s.netSatang), style: rtText(context, family: RTFont.mono, size: 20, weight: FontWeight.w700, color: RT.accent)),
            ],
          ),
        ],
      ),
    );
  }
}

class _Section extends StatelessWidget {
  const _Section(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Text(text.toUpperCase(), style: rtText(context, family: RTFont.mono, size: 12, weight: FontWeight.w700, color: RT.mutedForeground, letterSpacing: 2)),
  );
}

class _Panel extends StatelessWidget {
  const _Panel({required this.children});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(color: RT.surface2, borderRadius: BorderRadius.circular(16), border: Border.all(color: RT.border)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children),
  );
}

class _Row extends StatelessWidget {
  const _Row({required this.left, required this.middle, required this.right, this.color});
  final String left;
  final String middle;
  final String right;
  final Color? color;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(left, style: rtText(context, size: 15, color: color)),
              if (middle.isNotEmpty) Text(middle, style: rtText(context, size: 13, color: RT.mutedForeground)),
            ],
          ),
        ),
        const SizedBox(width: 12),
        Text(right, style: rtText(context, family: RTFont.mono, size: 16, color: color)),
      ],
    ),
  );
}

class _Empty extends StatelessWidget {
  const _Empty(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(20),
    decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), border: Border.all(color: RT.border)),
    child: Text(text, textAlign: TextAlign.center, style: rtText(context, size: 15, color: RT.mutedForeground)),
  );
}

class _Notice extends StatelessWidget {
  const _Notice({required this.message, required this.onRetry});
  final String message;
  final Future<void> Function() onRetry;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(color: RT.borderStrong)),
    child: Row(
      children: [
        const Icon(Icons.cloud_off),
        const SizedBox(width: 10),
        Expanded(child: Text(message, style: rtText(context, size: 14))),
        FilledButton(onPressed: onRetry, style: FilledButton.styleFrom(minimumSize: const Size(88, 48)), child: Text(context.tr('shared.retry'))),
      ],
    ),
  );
}
