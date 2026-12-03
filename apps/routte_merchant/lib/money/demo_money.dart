import '../today/pass_models.dart';
import 'money_models.dart';
import 'money_source.dart';

/// Sample money data for demo mode (never in release).
class DemoMoneySource implements MoneySource {
  PayoutAccount? _account;

  @override
  Future<List<PayoutLine>> lines(String poiId) async {
    final now = DateTime.now().toUtc();
    PayoutLine l(String run, int satang, DateTime start, DateTime end, String status, {bool claw = false, DateTime? paid, String stop = 's-a'}) =>
        PayoutLine(runId: run, stopId: stop, amountSatang: satang, isClawback: claw, createdAt: end.add(const Duration(days: 1)),
            periodStart: start, periodEnd: end, status: status, paidAt: paid);
    final d1 = now.subtract(const Duration(days: 27)), d2 = now.subtract(const Duration(days: 14)), d3 = now.subtract(const Duration(days: 13));
    return [
      for (var i = 0; i < 5; i++) l('run-2', 18000, d3, now, 'draft'),
      for (var i = 0; i < 6; i++) l('run-1', 18000, d1, d2, 'paid', paid: d3),
      l('run-1', 18000, d1, d2, 'paid', paid: d3, stop: 's-b'),
      l('run-1', -18000, d1, d2, 'paid', claw: true, paid: d3),
    ];
  }

  @override
  Future<List<PassRedemption>> history(String poiId, DateTime from, DateTime to) async {
    final now = DateTime.now().toUtc();
    return [
      for (var i = 0; i < 12; i++)
        PassRedemption(id: 'h$i', stopId: i % 3 == 0 ? 's-b' : 's-a', redeemedAt: now.subtract(Duration(days: i ~/ 2, hours: i)),
            merchantBudgetSatang: 18000, voided: i == 7),
    ];
  }

  @override
  Future<Map<String, StopLabel>> stopLabels(String poiId) async => const {
    's-a': StopLabel(menuTh: 'กาแฟดริป + ขนมปังหมูหยอง', menuEn: 'Pour-over coffee + pork floss toast'),
    's-b': StopLabel(menuTh: 'ชาชักเย็น + ขนมโอ้เอ๋ว', menuEn: 'Iced pulled tea + o-aew jelly'),
  };

  @override
  Future<PayoutAccount?> account(String poiId) async => _account;

  @override
  Future<void> saveAccount(String poiId, PayoutAccount a) async => _account = a;
}
