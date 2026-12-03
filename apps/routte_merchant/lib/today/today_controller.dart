import 'dart:async';

import 'package:flutter/foundation.dart';

import 'pass_models.dart';
import 'pass_source.dart';
import 'today_cache.dart';

/// Today's state machine: realtime first, a poll as the safety net, an offline
/// cache underneath.
///
/// - Realtime INSERT/UPDATE on pass_redemptions (by poi_id) triggers a refetch.
/// - While the channel is not connected we poll every [fastPoll]; while it is,
///   every [slowPoll] (a sleeping phone can lose the socket without telling us).
/// - [resume] (app foregrounded) and the network returning refetch at once.
/// - Offline: no fetches; the cached copy stays on screen with its timestamp.
class TodayController extends ChangeNotifier {
  TodayController({
    required this.poiId,
    required this.source,
    required this.cache,
    this.fastPoll = const Duration(seconds: 15),
    this.slowPoll = const Duration(seconds: 60),
    this.freshFor = const Duration(seconds: 8),
    DateTime Function()? now,
    this.onArrival,
  }) : _now = now ?? DateTime.now;

  final String poiId;
  final PassSource source;
  final TodayCache cache;
  final Duration fastPoll;
  final Duration slowPoll;
  final Duration freshFor;
  final DateTime Function() _now;

  /// Called once per redemption that lands while the screen is open (haptic, sound).
  final void Function(PassRedemption r)? onArrival;

  PassToday? data;
  bool loading = true;
  bool refreshFailed = false;
  bool live = false;
  bool online = true;
  bool fromCache = false;
  DateTime? lastUpdated;
  String? freshId;

  Set<String>? _known;
  Unsubscribe? _unsub;
  Timer? _poll;
  Timer? _freshTimer;
  bool _started = false;
  bool _disposed = false;
  bool _fetching = false;

  Future<void> start() async {
    if (_started) return;
    _started = true;
    final cached = await cache.read(poiId);
    if (cached != null && data == null && !_disposed) {
      data = cached.data;
      fromCache = true;
      lastUpdated = cached.savedAt;
      _known = cached.data.redeemedToday.map((r) => r.id).toSet();
      loading = false;
      _notify();
    }
    _unsub = source.subscribe(
      poiId,
      onChange: () => refresh(),
      onStatus: (v) {
        if (live == v) return;
        live = v;
        _armPoll();
        _notify();
      },
    );
    _armPoll();
    await refresh();
  }

  void _armPoll() {
    _poll?.cancel();
    if (_disposed) return;
    _poll = Timer.periodic(live ? slowPoll : fastPoll, (_) => refresh());
  }

  Future<void> refresh() async {
    if (_disposed || _fetching || !online) return;
    _fetching = true;
    try {
      final d = await source.fetchToday(poiId);
      if (_disposed) return;
      final ids = d.redeemedToday.map((r) => r.id).toSet();
      // The first load is not an "arrival"; only ids that show up afterwards are.
      final known = _known;
      if (known != null) {
        final arrived = d.redeemedToday.where((r) => !known.contains(r.id)).toList();
        if (arrived.isNotEmpty) {
          _markFresh(arrived.first.id);
          for (final r in arrived.reversed) {
            onArrival?.call(r);
          }
        }
      }
      _known = ids;
      data = d;
      fromCache = false;
      refreshFailed = false;
      lastUpdated = _now();
      unawaited(cache.write(poiId, d, lastUpdated!));
    } catch (_) {
      refreshFailed = true;
    } finally {
      _fetching = false;
      loading = false;
      _notify();
    }
  }

  void _markFresh(String id) {
    freshId = id;
    _freshTimer?.cancel();
    _freshTimer = Timer(freshFor, () {
      freshId = null;
      _notify();
    });
  }

  /// The app came back to the foreground.
  Future<void> resume() => refresh();

  /// Connectivity changed. Coming back online refetches immediately.
  Future<void> setOnline(bool v) async {
    if (online == v) return;
    online = v;
    if (!v) live = false;
    _notify();
    if (v) await refresh();
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _poll?.cancel();
    _freshTimer?.cancel();
    final u = _unsub;
    if (u != null) unawaited(u());
    super.dispose();
  }
}
