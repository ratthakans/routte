/// Shapes behind the Money tab. Money is integer satang. Tax columns
/// (WHT / VAT) are deliberately not read: Routte sells as an individual seller
/// (`seller_tax_mode = individual`) and the accountant has not confirmed the
/// treatment, so the app shows no tax lines.
class PayoutLine {
  const PayoutLine({
    required this.runId,
    required this.stopId,
    required this.amountSatang,
    required this.isClawback,
    required this.createdAt,
    this.periodStart,
    this.periodEnd,
    this.status,
    this.paidAt,
  });

  final String runId;
  final String? stopId;

  /// Negative on a clawback line.
  final int amountSatang;
  final bool isClawback;
  final DateTime createdAt;

  // From `payout_runs`, null while the venue can't read run rows (no owner
  // select policy yet).
  final DateTime? periodStart;
  final DateTime? periodEnd;
  final String? status; // draft | locked | paid
  final DateTime? paidAt;

  factory PayoutLine.fromJson(Map<String, dynamic> j) {
    final run = j['payout_runs'] is Map ? Map<String, dynamic>.from(j['payout_runs'] as Map) : null;
    DateTime? d(Object? v) => v == null ? null : DateTime.parse('$v');
    return PayoutLine(
      runId: '${j['payout_run_id']}',
      stopId: j['stop_id'] as String?,
      amountSatang: (j['amount_satang'] as num).toInt(),
      isClawback: j['kind'] == 'clawback',
      createdAt: DateTime.parse('${j['created_at']}'),
      periodStart: d(run?['period_start']),
      periodEnd: d(run?['period_end']),
      status: run?['status'] as String?,
      paidAt: d(run?['paid_at']),
    );
  }
}

/// One group of identical earning lines ("3 × ฿180 · the coffee set").
class StopTotal {
  const StopTotal({required this.stopId, required this.unitSatang, required this.count});
  final String? stopId;
  final int unitSatang;
  final int count;
  int get totalSatang => unitSatang * count;
}

class Statement {
  const Statement({
    required this.runId,
    required this.earnings,
    required this.clawbacks,
    required this.addedAt,
    this.periodStart,
    this.periodEnd,
    this.status,
    this.paidAt,
  });

  final String runId;
  final List<StopTotal> earnings;
  final List<PayoutLine> clawbacks;
  final DateTime addedAt;
  final DateTime? periodStart;
  final DateTime? periodEnd;
  final String? status;
  final DateTime? paidAt;

  int get earnedSatang => earnings.fold(0, (n, e) => n + e.totalSatang);
  int get clawbackSatang => clawbacks.fold(0, (n, l) => n + l.amountSatang); // ≤ 0
  int get netSatang => earnedSatang + clawbackSatang;
  int get redemptions => earnings.fold(0, (n, e) => n + e.count);
}

/// Groups lines by payout run, newest first.
List<Statement> buildStatements(List<PayoutLine> lines) {
  final byRun = <String, List<PayoutLine>>{};
  for (final l in lines) {
    byRun.putIfAbsent(l.runId, () => []).add(l);
  }
  final out = byRun.entries.map((e) {
    final ls = e.value;
    final groups = <String, List<PayoutLine>>{};
    for (final l in ls.where((l) => !l.isClawback)) {
      groups.putIfAbsent('${l.stopId}|${l.amountSatang}', () => []).add(l);
    }
    final first = ls.first;
    return Statement(
      runId: e.key,
      earnings: groups.values.map((g) => StopTotal(stopId: g.first.stopId, unitSatang: g.first.amountSatang, count: g.length)).toList(),
      clawbacks: ls.where((l) => l.isClawback).toList(),
      addedAt: ls.map((l) => l.createdAt).reduce((a, b) => a.isAfter(b) ? a : b),
      periodStart: first.periodStart,
      periodEnd: first.periodEnd,
      status: first.status,
      paidAt: first.paidAt,
    );
  }).toList();
  out.sort((a, b) => (b.periodEnd ?? b.addedAt).compareTo(a.periodEnd ?? a.addedAt));
  return out;
}

class DayTotal {
  const DayTotal({required this.day, required this.count, required this.satang});
  final DateTime day; // Bangkok calendar day (UTC midnight)
  final int count;
  final int satang;
}

class PayoutAccount {
  const PayoutAccount({required this.bank, required this.accountName, required this.accountNo, this.taxId});
  final String bank;
  final String accountName;
  final String accountNo;
  final String? taxId;

  /// Last four digits only — the counter screen is often in view of guests.
  String get maskedNo {
    final d = accountNo.replaceAll(RegExp(r'\D'), '');
    return d.length <= 4 ? '••••' : '•••• ${d.substring(d.length - 4)}';
  }
}

class StopLabel {
  const StopLabel({required this.menuTh, required this.menuEn});
  final String menuTh;
  final String menuEn;
  String menu(String lang) => lang == 'th' ? menuTh : menuEn;
}
