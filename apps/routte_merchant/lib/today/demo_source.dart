import 'dart:async';

import 'pass_models.dart';
import 'pass_source.dart';

/// Sample data for `--dart-define=DEMO_MODE=true` (debug/profile builds only —
/// main.dart refuses it in release). Never wired to a real venue.
class DemoPassSource implements PassSource {
  DemoPassSource() {
    final now = DateTime.now().toUtc();
    _today = PassToday(
      stops: const [
        PassStop(
          stopId: 's-a', routeSlug: 'old-town-slow',
          routeTitleTh: 'เมืองเก่าภูเก็ต · ช้าๆ แบบสถาปัตย์', routeTitleEn: 'Phuket Old Town · Slow architectural',
          timeSlot: '09:00', menuTh: 'กาแฟดริปหนึ่งแก้ว + ขนมปังไส้หมูหยองฮกเกี้ยน', menuEn: 'One pour-over coffee + Hokkien-style pork floss toast',
          merchantBudgetSatang: 18000,
        ),
        PassStop(
          stopId: 's-b', routeSlug: 'old-town-heritage',
          routeTitleTh: 'เมืองเก่าภูเก็ต · มรดกท้องถิ่น', routeTitleEn: 'Phuket Old Town · Local heritage',
          timeSlot: '10:30', menuTh: 'ชาชักเย็น + ขนมโอ้เอ๋ว', menuEn: 'Iced pulled tea + o-aew jelly dessert',
          merchantBudgetSatang: 18000,
        ),
      ],
      activePasses: 4,
      redeemedToday: [
        PassRedemption(id: 'r-1', stopId: 's-a', redeemedAt: now.subtract(const Duration(minutes: 40)), merchantBudgetSatang: 18000),
      ],
    );
  }

  late PassToday _today;
  final _listeners = <void Function()>{};

  @override
  Future<PassToday> fetchToday(String poiId) async => _today;

  @override
  Unsubscribe subscribe(String poiId, {required void Function() onChange, required void Function(bool live) onStatus}) {
    _listeners.add(onChange);
    scheduleMicrotask(() => onStatus(true));
    return () async {
      _listeners.remove(onChange);
    };
  }

  /// Demo refs: 00000000 → not found, 11111111 → already redeemed, anything
  /// else succeeds.
  @override
  Future<PassRedemption> redeem(String poiId, String ref) async {
    if (ref == '00000000') throw const RedeemException(RedeemError.notFound);
    if (ref == '11111111') throw const RedeemException(RedeemError.alreadyRedeemed);
    simulateArrival();
    return _today.redeemedToday.first;
  }

  /// Demo only: the next pass redeems, as the realtime event would.
  void simulateArrival() {
    if (_today.activePasses <= 0) return;
    final stop = _today.stops[_today.redeemedToday.length % _today.stops.length];
    _today = PassToday(
      stops: _today.stops,
      activePasses: _today.activePasses - 1,
      redeemedToday: [
        PassRedemption(
          id: 'r-${DateTime.now().microsecondsSinceEpoch}', stopId: stop.stopId,
          redeemedAt: DateTime.now().toUtc(), merchantBudgetSatang: stop.merchantBudgetSatang,
        ),
        ..._today.redeemedToday,
      ],
    );
    for (final l in List.of(_listeners)) {
      l();
    }
  }
}
