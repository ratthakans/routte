import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:routte_merchant/today/today_cache.dart';
import 'package:routte_merchant/today/today_controller.dart';

import 'support.dart';

void main() {
  test('first load is not an arrival; a redemption that lands later is, once', () {
    fakeAsync((fa) {
      final src = FakeSource(today(redeemed: [redemption('r1')]));
      final arrivals = <String>[];
      final c = TodayController(poiId: 'p', source: src, cache: MemoryTodayCache(), onArrival: (r) => arrivals.add(r.id));
      c.start();
      fa.flushMicrotasks();
      expect(arrivals, isEmpty);
      expect(c.data!.redeemedToday.length, 1);

      src.data = today(redeemed: [redemption('r2'), redemption('r1')], active: 2);
      src.emitChange();
      fa.flushMicrotasks();
      expect(arrivals, ['r2']);
      expect(c.freshId, 'r2');
      expect(c.data!.activePasses, 2);

      // the same data again is not another arrival
      src.emitChange();
      fa.flushMicrotasks();
      expect(arrivals, ['r2']);

      fa.elapse(const Duration(seconds: 9));
      expect(c.freshId, isNull);
      c.dispose();
    });
  });

  test('polls every 15 s while realtime is down and every 60 s while it is up', () {
    fakeAsync((fa) {
      final src = FakeSource(today());
      final c = TodayController(poiId: 'p', source: src, cache: MemoryTodayCache());
      c.start();
      fa.flushMicrotasks();
      final base = src.fetches;
      fa.elapse(const Duration(seconds: 30));
      expect(src.fetches - base, 2); // 15 s, 30 s

      src.setLive(true);
      fa.flushMicrotasks();
      final live = src.fetches;
      fa.elapse(const Duration(seconds: 59));
      expect(src.fetches, live); // quiet while the channel is connected
      fa.elapse(const Duration(seconds: 2));
      expect(src.fetches, live + 1);

      src.setLive(false); // socket dropped: back to the fast poll
      fa.flushMicrotasks();
      final dropped = src.fetches;
      fa.elapse(const Duration(seconds: 15));
      expect(src.fetches, dropped + 1);
      c.dispose();
    });
  });

  test('offline: no fetches, the cached copy stays; back online refetches at once', () {
    fakeAsync((fa) {
      final cache = MemoryTodayCache();
      cache.write('p', today(redeemed: [redemption('r1')]), DateTime.utc(2026, 12, 2, 3));
      final src = FakeSource(today(redeemed: [redemption('r1'), redemption('r2')]));
      final c = TodayController(poiId: 'p', source: src, cache: cache);
      c.setOnline(false);
      c.start();
      fa.flushMicrotasks();
      expect(c.fromCache, isTrue);
      expect(c.data!.redeemedToday.length, 1);
      expect(c.lastUpdated, DateTime.utc(2026, 12, 2, 3));
      fa.elapse(const Duration(minutes: 2));
      expect(src.fetches, 0);

      c.setOnline(true);
      fa.flushMicrotasks();
      expect(src.fetches, 1);
      expect(c.fromCache, isFalse);
      expect(c.data!.redeemedToday.length, 2);
      c.dispose();
    });
  });

  test('a failed refresh keeps what was on screen and says so', () {
    fakeAsync((fa) {
      final src = FakeSource(today(redeemed: [redemption('r1')]));
      final c = TodayController(poiId: 'p', source: src, cache: MemoryTodayCache());
      c.start();
      fa.flushMicrotasks();
      src.failWith = Exception('boom');
      c.refresh();
      fa.flushMicrotasks();
      expect(c.refreshFailed, isTrue);
      expect(c.data!.redeemedToday.length, 1);
      src.failWith = null;
      c.refresh();
      fa.flushMicrotasks();
      expect(c.refreshFailed, isFalse);
      c.dispose();
    });
  });

  test('with nothing cached and a failed first load there is no data (the screen shows Retry)', () {
    fakeAsync((fa) {
      final src = FakeSource(today())..failWith = Exception('boom');
      final c = TodayController(poiId: 'p', source: src, cache: MemoryTodayCache());
      c.start();
      fa.flushMicrotasks();
      expect(c.data, isNull);
      expect(c.loading, isFalse);
      expect(c.refreshFailed, isTrue);
      c.dispose();
    });
  });

  test('dispose unsubscribes the realtime channel', () {
    fakeAsync((fa) {
      final src = FakeSource(today());
      final c = TodayController(poiId: 'p', source: src, cache: MemoryTodayCache());
      c.start();
      fa.flushMicrotasks();
      c.dispose();
      fa.flushMicrotasks();
      expect(src.unsubscribed, isTrue);
    });
  });
}
