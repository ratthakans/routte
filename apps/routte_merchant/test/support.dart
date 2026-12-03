import 'dart:async';

import 'package:routte_merchant/today/pass_models.dart';
import 'package:routte_merchant/today/pass_source.dart';

PassStop stop(String id, {String menuEn = 'Pour-over coffee', String menuTh = 'กาแฟดริป', int budget = 18000}) => PassStop(
  stopId: id, routeSlug: 'r', routeTitleTh: 'เส้นทาง', routeTitleEn: 'Route', timeSlot: '09:00',
  menuTh: menuTh, menuEn: menuEn, merchantBudgetSatang: budget,
);

PassRedemption redemption(String id, {String stopId = 's1', DateTime? at, int budget = 18000}) =>
    PassRedemption(id: id, stopId: stopId, redeemedAt: at ?? DateTime.utc(2026, 12, 2, 2, 12), merchantBudgetSatang: budget);

PassToday today({List<PassRedemption> redeemed = const [], int active = 3, List<PassStop>? stops}) =>
    PassToday(stops: stops ?? [stop('s1')], activePasses: active, redeemedToday: redeemed);

/// A scriptable PassSource.
class FakeSource implements PassSource {
  FakeSource(this.data);
  PassToday data;
  Object? failWith;
  int fetches = 0;
  void Function()? _onChange;
  void Function(bool)? _onStatus;
  bool unsubscribed = false;

  @override
  Future<PassToday> fetchToday(String poiId) async {
    fetches++;
    if (failWith != null) throw failWith!;
    return data;
  }

  @override
  Unsubscribe subscribe(String poiId, {required void Function() onChange, required void Function(bool live) onStatus}) {
    _onChange = onChange;
    _onStatus = onStatus;
    return () async {
      unsubscribed = true;
    };
  }

  void emitChange() => _onChange?.call();
  void setLive(bool v) => _onStatus?.call(v);
}
