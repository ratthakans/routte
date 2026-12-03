import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'route_models.dart';

/// The Routte in hand and the ones kept for later. Persisted, so a cold start
/// (iOS killed the app) lands back on the day rather than an empty screen.
class RouteStore extends ChangeNotifier {
  RouteStore._();
  static final I = RouteStore._();

  static const _kCurrent = 'route.current';
  static const _kSaved = 'route.saved';

  RRoute? current;
  List<RRoute> saved = [];
  SharedPreferences? _p;

  Future<void> load() async {
    _p = await SharedPreferences.getInstance();
    try {
      final c = _p!.getString(_kCurrent);
      if (c != null) {
        final m = jsonDecode(c);
        if (m is Map<String, dynamic>) current = RRoute(m..remove('_writing'));
      }
      final s = _p!.getStringList(_kSaved) ?? const [];
      saved = s
          .map((e) => jsonDecode(e))
          .whereType<Map<String, dynamic>>()
          .map(RRoute.new)
          .toList();
    } catch (_) {
      current = null;
    }
  }

  void setCurrent(RRoute? r) {
    current = r;
    _persist();
    notifyListeners();
  }

  bool isSaved(RRoute r) =>
      saved.any((s) => s.id == r.id || (s.name == r.name && s.city == r.city));

  void save(RRoute r) {
    if (isSaved(r)) return;
    final clean = RRoute({...r.j}..remove('_writing'));
    saved = [clean, ...saved].take(20).toList();
    _p?.setStringList(_kSaved, saved.map((e) => jsonEncode(e.j)).toList());
    notifyListeners();
  }

  void _persist() {
    final p = _p;
    if (p == null) return;
    if (current == null) {
      p.remove(_kCurrent);
    } else {
      p.setString(_kCurrent, jsonEncode(current!.j));
    }
  }
}
