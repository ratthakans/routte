import 'package:supabase_flutter/supabase_flutter.dart';

/// Member Passport data — same tables and RPCs as src/lib/passport.ts and
/// passportGame.ts.
SupabaseClient get _db => Supabase.instance.client;

class TokenResult {
  TokenResult(this.token, this.expiresAt);
  final String token;
  final DateTime expiresAt;
}

/// A one-time redemption code (single-use, 60 s, minted server-side).
/// Returns a [TokenResult] or an error string (rate_limited, unauthenticated…).
Future<Object> issueToken() async {
  try {
    final d = await _db.rpc('issue_redemption_token');
    if (d is Map && d['ok'] == true) {
      return TokenResult(
        d['token'] as String,
        DateTime.parse(d['expires_at'] as String),
      );
    }
    return (d is Map ? d['reason'] : null)?.toString() ?? 'failed';
  } on PostgrestException catch (e) {
    final m = e.message.toLowerCase();
    if (m.contains('rate')) return 'rate_limited';
    if (m.contains('jwt') || m.contains('auth')) return 'unauthenticated';
    return 'failed';
  } catch (_) {
    return 'failed';
  }
}

class TierInfo {
  TierInfo(this.pro, this.expiresAt);
  final bool pro;
  final DateTime? expiresAt;
}

Future<TierInfo> getTier(String uid) async {
  final r = await _db
      .from('user_subscriptions')
      .select('tier,status,expires_at')
      .eq('user_id', uid)
      .maybeSingle();
  final exp = r?['expires_at'] == null
      ? null
      : DateTime.tryParse('${r!['expires_at']}');
  final live = exp == null || exp.isAfter(DateTime.now());
  final pro =
      r != null && r['status'] == 'active' && live && r['tier'] == 'pro';
  return TierInfo(pro, pro ? exp : null);
}

class Stamp {
  Stamp(this.venue, this.valueDesc, this.amount, this.createdAt, this.city);
  final String venue;
  final String? valueDesc, city;
  final num? amount;
  final DateTime createdAt;
}

int estimateSaved(String? valueDesc, num? amount) {
  if (amount == null || amount <= 0) return 0;
  final pct = RegExp(r'(\d+(?:\.\d+)?)\s*%').firstMatch(valueDesc ?? '');
  if (pct != null) return (amount * (double.parse(pct[1]!) / 100)).round();
  if (valueDesc != null &&
      RegExp('free', caseSensitive: false).hasMatch(valueDesc)) {
    return amount.round();
  }
  return 0;
}

Future<({List<Stamp> stamps, int saved})> getStamps(String uid) async {
  final rows = await _db
      .from('redemptions')
      .select('id,value_desc,amount,status,created_at,pois(name,city)')
      .eq('user_id', uid)
      .inFilter('status', ['confirmed', 'verified'])
      .order('created_at', ascending: false)
      .limit(50);
  var saved = 0;
  final stamps = <Stamp>[];
  for (final r in rows) {
    final poi = r['pois'] as Map?;
    stamps.add(
      Stamp(
        (poi?['name'] ?? 'A venue').toString(),
        r['value_desc'] as String?,
        r['amount'] as num?,
        DateTime.tryParse('${r['created_at']}') ?? DateTime.now(),
        poi?['city'] as String?,
      ),
    );
    if (r['status'] == 'confirmed') {
      saved += estimateSaved(r['value_desc'] as String?, r['amount'] as num?);
    }
  }
  return (stamps: stamps, saved: saved);
}

class Perk {
  Perk(this.poiName, this.title, this.valueDesc, this.category);
  final String poiName, valueDesc;
  final String? title, category;
}

/// Published deals the member is eligible for, near them.
Future<List<Perk>> getPerks(String city) async {
  try {
    final d = await _db.rpc('member_perks', params: {'p_city': city});
    return [
      for (final r in (d as List? ?? const []))
        Perk(
          '${r['poi_name']}',
          r['title'] as String?,
          '${r['value_desc'] ?? ''}',
          r['category'] as String?,
        ),
    ];
  } catch (_) {
    return const [];
  }
}

class Progress {
  Progress(
    this.level,
    this.xp,
    this.levelMin,
    this.levelMax,
    this.trips,
    this.cities,
    this.stamps,
  );
  final int level, xp, levelMin, levelMax, trips, cities, stamps;
}

Future<Progress?> getProgress() async {
  try {
    final d = await _db.rpc('passport_progress');
    if (d is! Map || d['level'] == null) return null;
    int n(String k) => (d[k] as num?)?.round() ?? 0;
    return Progress(
      n('level'),
      n('xp'),
      n('level_min'),
      n('level_max'),
      n('trips'),
      n('cities'),
      n('stamps'),
    );
  } catch (_) {
    return null;
  }
}

/// A signup trigger pre-fills display_name with the email local-part, so a
/// name that still equals it counts as "not set yet".
String? chosenName(String? display, String? email) {
  final d = display?.trim() ?? '';
  if (d.isEmpty) return null;
  final local = (email ?? '').split('@').first.toLowerCase();
  if (local.isNotEmpty && d.toLowerCase() == local) return null;
  return d;
}
