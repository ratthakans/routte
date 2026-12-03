import 'package:flutter/foundation.dart' show kDebugMode, visibleForTesting;
import 'package:supabase_flutter/supabase_flutter.dart';

import 'pass_store.dart';

/// Route Pass backend — the same RPCs as src/lib/pass.ts (pass_wallet,
/// pass_redeem_start, pass_redeem_confirm, pass_guestbook_add). Money is
/// integer satang.
class PassStop {
  PassStop({
    required this.id,
    required this.position,
    required this.timeSlot,
    required this.title,
    required this.menu,
    required this.why,
    required this.venue,
    this.lat,
    this.lng,
    this.photoUrl,
    required this.storeValueSatang,
    this.redeemedAt,
  });
  final String id, timeSlot, title, menu, why, venue;
  final int position, storeValueSatang;
  final double? lat, lng;
  final String? photoUrl;
  final DateTime? redeemedAt;
}

class PassWallet {
  PassWallet({
    required this.status,
    required this.buyerName,
    required this.expiresAt,
    required this.validFrom,
    required this.title,
    this.titleEn,
    this.titleTh,
    required this.area,
    required this.city,
    required this.storeValueSatang,
    required this.stops,
    required this.notes,
    this.cached = false,
    this.slug = '',
    this.vibe = '',
    this.ref,
  });
  final String status; // pending | paid | expired | refunded | cancelled
  final String? buyerName;
  final DateTime? expiresAt, validFrom;
  final String title, area, city;

  /// Both languages, so a saved pass reads correctly after switching.
  final String? titleEn, titleTh;
  final String slug, vibe; // the route page and its Vibe id
  final int storeValueSatang;
  final List<PassStop> stops;
  final Map<String, String> notes; // stopId → note
  /// True when shown from the copy saved on this device (no signal).
  final bool cached;

  /// Short reference of the order, for redeeming by hand.
  final String? ref;
  bool get usable => status == 'paid';
}

/// Result of an RPC: data or an error code (not_paid, expired, wrong_stop,
/// already_redeemed, too_many, code_invalid_or_expired, network, …).
class PassResult<T> {
  PassResult.ok(this.data) : code = null;
  PassResult.fail(this.code) : data = null;
  final T? data;
  final String? code;
  bool get ok => code == null;
}

class RedeemCode {
  RedeemCode(this.code, this.expiresAt);
  final String code;
  final DateTime expiresAt;
}

class PassApi {
  PassApi._();
  static SupabaseClient get _sb => Supabase.instance.client;
  static String _pick(Map o, String key, String lang) =>
      (o['${key}_$lang'] ?? o['${key}_en'] ?? o['${key}_th'] ?? '').toString();
  static String? _text(dynamic v) =>
      v == null || v.toString().isEmpty ? null : v.toString();
  static double? _num(dynamic v) =>
      v == null || v == '' ? null : double.tryParse(v.toString());
  static String? _https(dynamic v) =>
      v is String && v.startsWith('https://') ? v : null;

  /// The wallet. A good answer is saved on the device; when the network fails
  /// the last saved copy is shown instead (marked `cached`), so the stops, the
  /// menu and the directions are still there with no signal.
  static Future<PassResult<PassWallet>> wallet(
    String token,
    String lang,
  ) async {
    dynamic data;
    try {
      data = _isMock(token)
          ? _mockWallet()
          : await _sb.rpc('pass_wallet', params: {'p_token': token});
    } catch (_) {
      final saved = await PassStore.cachedWallet(token);
      final w = saved == null ? null : _parse(saved, lang, cached: true);
      return w == null ? PassResult.fail('network') : PassResult.ok(w);
    }
    final w = data is Map ? _parse(data, lang) : null;
    if (w == null) return PassResult.fail('not_found');
    if (!_isMock(token)) PassStore.cacheWallet(token, data as Map);
    return PassResult.ok(w);
  }

  @visibleForTesting
  static PassWallet? parseWallet(Map data, String lang) => _parse(data, lang);

  static PassWallet? _parse(Map data, String lang, {bool cached = false}) {
    try {
      if (data['route'] is! Map) return null;
      final redeemed = <String, DateTime>{
        for (final r in (data['redeemed'] as List? ?? []))
          r['stop_id'].toString(): DateTime.parse(r['redeemed_at'].toString()),
      };
      final route = data['route'] as Map;
      final order = (data['order'] ?? {}) as Map;
      final stops = [
        ...(route['stops'] as List? ?? []),
      ]..sort((a, b) => (a['position'] as num).compareTo(b['position'] as num));
      return PassWallet(
        cached: cached,
        slug: (route['slug'] ?? '').toString(),
        vibe: (route['vibe'] ?? '').toString(),
        ref: _text(order['ref']),
        status: (order['status'] ?? 'pending').toString(),
        buyerName: order['buyer_name']?.toString(),
        expiresAt: order['expires_at'] == null
            ? null
            : DateTime.tryParse(order['expires_at'].toString()),
        validFrom: order['valid_from'] == null
            ? null
            : DateTime.tryParse(order['valid_from'].toString()),
        title: _pick(route, 'title', lang),
        titleEn: route['title_en']?.toString(),
        titleTh: route['title_th']?.toString(),
        area: (route['area'] ?? '').toString(),
        city: (route['city'] ?? '').toString(),
        storeValueSatang: ((route['store_value_satang'] ?? 0) as num).toInt(),
        stops: [
          for (final s in stops)
            PassStop(
              id: s['id'].toString(),
              position: (s['position'] as num).toInt(),
              timeSlot: (s['time_slot'] ?? '').toString(),
              title: _pick(s, 'title', lang),
              menu: _pick(s, 'menu', lang),
              why: _pick(s, 'why', lang),
              venue: (s['venue'] ?? '').toString(),
              lat: _num(s['lat']),
              lng: _num(s['lng']),
              photoUrl: _https(s['photo_url']),
              storeValueSatang: ((s['store_value_satang'] ?? 0) as num).toInt(),
              redeemedAt: redeemed[s['id'].toString()],
            ),
        ],
        notes: {
          for (final n in (data['notes'] as List? ?? []))
            n['stop_id'].toString(): n['body'].toString(),
        },
      );
    } catch (_) {
      return null;
    }
  }

  /// The signed-in buyer's passes — `my_passes()`: the paid or refunded orders
  /// bought with the account's confirmed email, newest first. Each `wallet_token`
  /// works with the same RPCs as a token from the purchase email. Null when
  /// signed out or the call fails; the caller shows the passes saved on the device.
  static Future<List<SavedPass>?> myPasses() async {
    if (_sb.auth.currentUser == null) return null;
    try {
      return parseMyPasses(await _sb.rpc('my_passes'));
    } catch (_) {
      return null;
    }
  }

  @visibleForTesting
  static List<SavedPass>? parseMyPasses(Object? data) {
    if (data is! List) return null;
    final out = <SavedPass>[];
    for (final r in data) {
      if (r is! Map) continue;
      final token = _text(r['wallet_token']);
      if (token == null) continue;
      out.add(
        SavedPass(
          token: token,
          titleEn: _text(r['title_en']),
          titleTh: _text(r['title_th']),
          status: _text(r['status']),
          expiresAt: DateTime.tryParse((r['expires_at'] ?? '').toString()),
          buyerName: _text(r['buyer_name']),
          ref: _text(r['ref']),
          stopsRedeemed: (r['stops_redeemed'] as num?)?.toInt(),
          stopsTotal: (r['stops_total'] as num?)?.toInt(),
          fromAccount: true,
        ),
      );
    }
    return out;
  }

  static String _err(dynamic data) => data is Map && data['error'] is String
      ? data['error'] as String
      : 'unknown';

  static Future<PassResult<RedeemCode>> redeemStart(
    String token,
    String stopId,
  ) async {
    if (_isMock(token)) {
      if (_mockRedeemed.containsKey(stopId)) {
        return PassResult.fail('already_redeemed');
      }
      _mockCode = (100000 + (DateTime.now().microsecondsSinceEpoch % 900000))
          .toString();
      return PassResult.ok(
        RedeemCode(_mockCode!, DateTime.now().add(const Duration(seconds: 90))),
      );
    }
    try {
      final data = await _sb.rpc(
        'pass_redeem_start',
        params: {'p_token': token, 'p_stop_id': stopId},
      );
      if (data is! Map || data['error'] != null || data['code'] == null) {
        return PassResult.fail(_err(data));
      }
      final exp = data['expires_at'] == null
          ? null
          : DateTime.tryParse(data['expires_at'].toString());
      return PassResult.ok(
        RedeemCode(
          data['code'].toString(),
          exp ?? DateTime.now().add(const Duration(seconds: 90)),
        ),
      );
    } catch (_) {
      return PassResult.fail('network');
    }
  }

  static Future<PassResult<void>> redeemConfirm(
    String token,
    String stopId,
    String code,
  ) async {
    if (_isMock(token)) {
      if (code != _mockCode) return PassResult.fail('code_invalid_or_expired');
      _mockRedeemed[stopId] = DateTime.now().toUtc().toIso8601String();
      return PassResult.ok(null);
    }
    try {
      final data = await _sb.rpc(
        'pass_redeem_confirm',
        params: {'p_token': token, 'p_stop_id': stopId, 'p_code': code},
      );
      return data is Map && data['ok'] == true
          ? PassResult.ok(null)
          : PassResult.fail(_err(data));
    } catch (_) {
      return PassResult.fail('network');
    }
  }

  static Future<PassResult<void>> addNote(
    String token,
    String stopId,
    String body,
  ) async {
    final text = body.trim();
    if (text.isEmpty) return PassResult.fail('unknown');
    if (_isMock(token)) {
      _mockNotes[stopId] = text;
      return PassResult.ok(null);
    }
    try {
      final data = await _sb.rpc(
        'pass_guestbook_add',
        params: {
          'p_token': token,
          'p_stop_id': stopId,
          'p_body': text.length > 280 ? text.substring(0, 280) : text,
        },
      );
      return data is Map && data['ok'] == true
          ? PassResult.ok(null)
          : PassResult.fail(_err(data));
    } catch (_) {
      return PassResult.fail('network');
    }
  }

  // ── Debug-only sample pass (token "mock-token"), the same idea as the web's
  // ?mock=1: lets the UI be checked without a purchase. Compiled out of release.
  static bool _isMock(String token) => kDebugMode && token == 'mock-token';
  static final _mockRedeemed = <String, String>{};
  static final _mockNotes = <String, String>{};
  static String? _mockCode;

  static Map<String, dynamic> _mockWallet() {
    Map<String, dynamic> stop(
      int n,
      String time,
      String venue,
      String en,
      String th,
      String menuEn,
      String menuTh,
      String whyEn,
      String whyTh,
      int value,
    ) => {
      'id': 'mock-stop-$n',
      'position': n,
      'time_slot': time,
      'venue': venue,
      'lat': 7.8847,
      'lng': 98.3883,
      'title_en': en,
      'title_th': th,
      'menu_en': menuEn,
      'menu_th': menuTh,
      'why_en': whyEn,
      'why_th': whyTh,
      'store_value_satang': value,
    };
    return {
      'order': {
        'id': 'mock-order',
        'ref': '3F9A1C7B',
        'status': 'paid',
        'buyer_name': 'Mali',
        'locale': 'en',
        'expires_at': DateTime.now()
            .add(const Duration(days: 30))
            .toIso8601String(),
        'amount_satang': 129000,
      },
      'route': {
        'id': 'mock-route',
        'slug': 'phuket-old-town-slow',
        'vibe': 'slow_architectural',
        'city': 'Phuket',
        'area': 'Old Town',
        'store_value_satang': 155000,
        'title_en': 'Slow Old Town — shophouses, kopi and print',
        'title_th': 'เมืองเก่าแบบช้า ๆ — ห้องแถว กาแฟ และงานพิมพ์',
        'stops': [
          stop(
            1,
            '09:00',
            'Thalang Kopi Counter',
            'Kopi and kaya toast on Thalang Road',
            'กาแฟโบราณและขนมปังสังขยา ถนนถลาง',
            'Hand-dripped kopi + kaya toast set',
            'กาแฟโบราณ + ขนมปังสังขยา 1 เซ็ต',
            'The shophouse has pulled coffee since the tin-mining days. Sit at the marble counter.',
            'ห้องแถวนี้ชงกาแฟมาตั้งแต่ยุคเหมืองดีบุก นั่งที่เคาน์เตอร์หินอ่อน',
            40000,
          ),
          stop(
            2,
            '10:30',
            'Soi Romanee Print Studio',
            'Pull your own print on Soi Romanee',
            'พิมพ์ภาพของคุณเองที่ซอยรมณีย์',
            'Block-print a postcard + tea',
            'พิมพ์บล็อกโปสการ์ด 1 ใบ + ชา',
            'A two-person studio in a Sino-Portuguese shophouse.',
            'สตูดิโอเล็ก ๆ สองคนในห้องแถวชิโน-โปรตุกีส',
            35000,
          ),
          stop(
            3,
            '12:30',
            'Dibuk Road Noodle House',
            'Hokkien mee lunch on Dibuk Road',
            'หมี่ฮกเกี้ยนมื้อเที่ยง ถนนดีบุก',
            'Hokkien noodles + herbal iced tea',
            'หมี่ฮกเกี้ยน + ชาสมุนไพรเย็น',
            'Third generation, one wok, one recipe.',
            'รุ่นที่สามแล้ว กระทะเดียว สูตรเดียว',
            45000,
          ),
          stop(
            4,
            '15:00',
            'Krabi Road Zero-Proof Bar',
            'Zero-proof tasting to close the day',
            'เครื่องดื่มไร้แอลกอฮอล์ ปิดท้ายวัน',
            'Three-glass zero-proof flight (0.0% ABV)',
            'เซ็ตเครื่องดื่มไร้แอลกอฮอล์ 3 แก้ว (0.0%)',
            'Local fruit, bitter bark and smoked tea. No alcohol.',
            'ผลไม้ท้องถิ่น เปลือกไม้ขม และชารมควัน ไม่มีแอลกอฮอล์',
            35000,
          ),
        ],
      },
      'redeemed': [
        for (final e in _mockRedeemed.entries)
          {'stop_id': e.key, 'redeemed_at': e.value},
      ],
      'notes': [
        for (final e in _mockNotes.entries) {'stop_id': e.key, 'body': e.value},
      ],
    };
  }
}
