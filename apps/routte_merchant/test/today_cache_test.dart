import 'package:flutter_test/flutter_test.dart';
import 'package:routte_merchant/today/today_cache.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support.dart';

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('round trips today\'s data', () async {
    final cache = PrefsTodayCache();
    final now = DateTime.now();
    await cache.write('p1', today(redeemed: [redemption('r1')]), now);
    final back = await cache.read('p1');
    expect(back!.data.redeemedToday.single.id, 'r1');
    expect(back.savedAt.difference(now).inSeconds.abs(), lessThan(2));
    expect(await cache.read('other'), isNull);
  });

  test('yesterday\'s "served today" is never shown as today\'s', () async {
    final cache = PrefsTodayCache();
    await cache.write('p1', today(redeemed: [redemption('r1')]), DateTime.now().subtract(const Duration(days: 1)));
    expect(await cache.read('p1'), isNull);
  });
}
