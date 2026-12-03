import 'package:flutter_test/flutter_test.dart';
import 'package:routte_merchant/today/pass_models.dart';

void main() {
  // Exactly what merchant_pass_today returns in contract v2.
  final json = {
    'stops': [
      {
        'stop_id': 'a', 'route_slug': 'old-town', 'route_title_th': 'เมืองเก่า', 'route_title_en': 'Old Town',
        'time_slot': '09:00', 'menu_th': 'กาแฟ', 'menu_en': 'Coffee', 'merchant_budget_satang': 18000,
      },
    ],
    'active_passes': 4,
    'redeemed_today': [
      {'id': 'r1', 'stop_id': 'a', 'redeemed_at': '2026-12-02T02:12:00+00:00', 'merchant_budget_satang': 18000},
      {'id': 'r2', 'stop_id': 'a', 'redeemed_at': '2026-12-02T03:00:00Z', 'merchant_budget_satang': 18000},
    ],
  };

  test('parses the contract shape and sums today\'s budget in satang', () {
    final d = PassToday.fromJson(json);
    expect(d.stops.single.menu('th'), 'กาแฟ');
    expect(d.stops.single.menu('en'), 'Coffee');
    expect(d.activePasses, 4);
    expect(d.redeemedToday.length, 2);
    expect(d.todayBudgetSatang, 36000);
    expect(d.stopById('a')?.routeSlug, 'old-town');
    expect(d.stopById('zzz'), isNull);
  });

  test('survives a cache round trip', () {
    final d = PassToday.fromJson(json);
    final back = PassToday.fromJson(d.toJson());
    expect(back.redeemedToday.map((r) => r.id), ['r1', 'r2']);
    expect(back.redeemedToday.first.redeemedAt, d.redeemedToday.first.redeemedAt);
    expect(back.todayBudgetSatang, 36000);
  });

  test('tolerates missing lists and null counts', () {
    final d = PassToday.fromJson({});
    expect(d.stops, isEmpty);
    expect(d.activePasses, 0);
    expect(d.redeemedToday, isEmpty);
  });
}
