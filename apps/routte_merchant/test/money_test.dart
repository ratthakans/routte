import 'package:flutter_test/flutter_test.dart';
import 'package:routte_merchant/core/format.dart';
import 'package:routte_merchant/money/money_models.dart';
import 'package:routte_merchant/money/money_screen.dart';
import 'package:routte_merchant/today/pass_models.dart';

PayoutLine line(String run, int satang, {bool claw = false, String stop = 's1', DateTime? end}) => PayoutLine(
  runId: run, stopId: stop, amountSatang: satang, isClawback: claw, createdAt: end ?? DateTime.utc(2026, 12, 15),
  periodStart: end == null ? null : DateTime.utc(2026, 12, 1), periodEnd: end,
);

void main() {
  test('parses a line, reading the run when visible and tolerating it when not', () {
    final base = {'payout_run_id': 'r', 'stop_id': 's', 'amount_satang': -18000, 'kind': 'clawback', 'created_at': '2026-12-15T03:00:00Z'};
    final hidden = PayoutLine.fromJson({...base, 'payout_runs': null});
    expect(hidden.isClawback, isTrue);
    expect(hidden.periodStart, isNull);
    expect(hidden.status, isNull);
    final seen = PayoutLine.fromJson({...base, 'payout_runs': {'period_start': '2026-12-01', 'period_end': '2026-12-14', 'status': 'paid', 'paid_at': '2026-12-16T00:00:00Z'}});
    expect(seen.status, 'paid');
    expect(seen.periodEnd, DateTime.parse('2026-12-14'));
  });

  test('a statement groups earnings by stop and nets clawbacks (negative lines)', () {
    final s = buildStatements([
      line('a', 18000), line('a', 18000), line('a', 18000, stop: 's2'),
      line('a', -18000, claw: true),
    ]).single;
    expect(s.redemptions, 3);
    expect(s.earnedSatang, 54000);
    expect(s.clawbackSatang, -18000);
    expect(s.netSatang, 36000);
    expect(s.earnings.length, 2);
  });

  test('newest statement first', () {
    final out = buildStatements([line('old', 1, end: DateTime.utc(2026, 11, 14)), line('new', 1, end: DateTime.utc(2026, 12, 14))]);
    expect(out.map((s) => s.runId), ['new', 'old']);
  });

  test('redemptions group by Bangkok day and voided ones do not count', () {
    PassRedemption r(String id, DateTime at, {bool voided = false}) =>
        PassRedemption(id: id, stopId: 's', redeemedAt: at, merchantBudgetSatang: 18000, voided: voided);
    final days = totalsByDay([
      r('1', DateTime.utc(2026, 12, 1, 16)), // 23:00 Bangkok, 1 Dec
      r('2', DateTime.utc(2026, 12, 1, 18)), // 01:00 Bangkok, 2 Dec
      r('3', DateTime.utc(2026, 12, 2, 3)),
      r('4', DateTime.utc(2026, 12, 2, 4), voided: true),
    ]);
    expect(days.map((d) => (d.day.day, d.count, d.satang)), [(2, 2, 36000), (1, 1, 18000)]);
  });

  test('periods read as ranges, never M/D/Y, with the Buddhist year in Thai', () {
    expect(formatRange(DateTime.utc(2026, 12, 1), DateTime.utc(2026, 12, 14), 'en'), '1–14 Dec 2026');
    expect(formatRange(DateTime.utc(2026, 11, 27), DateTime.utc(2026, 12, 10), 'en'), '27 Nov–10 Dec 2026');
    expect(formatRange(DateTime.utc(2026, 12, 1), DateTime.utc(2026, 12, 14), 'th'), '1–14 ธ.ค. 2569');
  });

  test('the account number is masked to its last four digits', () {
    expect(const PayoutAccount(bank: 'b', accountName: 'n', accountNo: '123-4-56789-0').maskedNo, '•••• 7890');
    expect(const PayoutAccount(bank: 'b', accountName: 'n', accountNo: '12').maskedNo, '••••');
  });
}
