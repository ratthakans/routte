import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'pass_models.dart';

class CachedToday {
  const CachedToday(this.data, this.savedAt);
  final PassToday data;
  final DateTime savedAt;
}

/// The last good Today, so a counter that loses signal (or is opened offline)
/// still shows what to serve instead of a blank screen.
abstract class TodayCache {
  Future<CachedToday?> read(String poiId);
  Future<void> write(String poiId, PassToday data, DateTime at);
}

class PrefsTodayCache implements TodayCache {
  String _key(String poiId) => 'today-cache:$poiId';

  @override
  Future<CachedToday?> read(String poiId) async {
    try {
      final raw = (await SharedPreferences.getInstance()).getString(_key(poiId));
      if (raw == null) return null;
      final j = jsonDecode(raw) as Map<String, dynamic>;
      final saved = DateTime.parse('${j['saved_at']}');
      // Yesterday's "served today" must not read as today's.
      if (!_sameBangkokDay(saved, DateTime.now())) return null;
      return CachedToday(PassToday.fromJson(Map<String, dynamic>.from(j['data'] as Map)), saved);
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> write(String poiId, PassToday data, DateTime at) async {
    try {
      await (await SharedPreferences.getInstance()).setString(
        _key(poiId),
        jsonEncode({'saved_at': at.toUtc().toIso8601String(), 'data': data.toJson()}),
      );
    } catch (_) {/* best effort */}
  }
}

bool _sameBangkokDay(DateTime a, DateTime b) {
  final x = a.toUtc().add(const Duration(hours: 7));
  final y = b.toUtc().add(const Duration(hours: 7));
  return x.year == y.year && x.month == y.month && x.day == y.day;
}

/// In-memory cache for tests.
class MemoryTodayCache implements TodayCache {
  final _m = <String, CachedToday>{};
  @override
  Future<CachedToday?> read(String poiId) async => _m[poiId];
  @override
  Future<void> write(String poiId, PassToday data, DateTime at) async => _m[poiId] = CachedToday(data, at);
}
