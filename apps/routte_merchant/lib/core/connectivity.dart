import 'dart:async';

import 'package:connectivity_plus/connectivity_plus.dart';

/// "Is there any network?" as a stream, so screens can show the offline strip
/// and refetch when it returns. (Reachability of our own backend is still
/// judged by whether a fetch succeeds.)
abstract class OnlineMonitor {
  Future<bool> current();
  Stream<bool> get changes;
}

class ConnectivityOnlineMonitor implements OnlineMonitor {
  final _c = Connectivity();
  static bool _has(List<ConnectivityResult> r) => r.any((e) => e != ConnectivityResult.none);

  @override
  Future<bool> current() async => _has(await _c.checkConnectivity());

  @override
  Stream<bool> get changes => _c.onConnectivityChanged.map(_has).distinct();
}
