import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

/// A pass this device has opened. The token is the secret in the wallet link,
/// so it stays on the device (and in the buyer's own account, via my_passes).
class SavedPass {
  SavedPass({
    required this.token,
    this.titleEn,
    this.titleTh,
    this.status,
    this.expiresAt,
    this.buyerName,
    this.ref,
    this.stopsRedeemed,
    this.stopsTotal,
    this.fromAccount = false,
  });
  final String token;
  final String? titleEn, titleTh, status, buyerName;
  final DateTime? expiresAt;
  final String? ref;
  final int? stopsRedeemed, stopsTotal;
  final bool fromAccount;

  String title(String lang) =>
      (lang == 'th' ? titleTh ?? titleEn : titleEn ?? titleTh) ?? '';

  SavedPass merge(SavedPass o) => SavedPass(
    token: token,
    titleEn: o.titleEn ?? titleEn,
    titleTh: o.titleTh ?? titleTh,
    status: o.status ?? status,
    expiresAt: o.expiresAt ?? expiresAt,
    buyerName: o.buyerName ?? buyerName,
    ref: o.ref ?? ref,
    stopsRedeemed: o.stopsRedeemed ?? stopsRedeemed,
    stopsTotal: o.stopsTotal ?? stopsTotal,
    fromAccount: fromAccount || o.fromAccount,
  );

  Map<String, dynamic> toJson() => {
    'token': token,
    'title_en': titleEn,
    'title_th': titleTh,
    'status': status,
    'expires_at': expiresAt?.toIso8601String(),
    'buyer_name': buyerName,
    'ref': ref,
    'stops_redeemed': stopsRedeemed,
    'stops_total': stopsTotal,
  };

  static SavedPass? fromJson(Object? j) {
    if (j is! Map || j['token'] is! String) return null;
    return SavedPass(
      token: j['token'] as String,
      titleEn: j['title_en']?.toString(),
      titleTh: j['title_th']?.toString(),
      status: j['status']?.toString(),
      expiresAt: j['expires_at'] == null
          ? null
          : DateTime.tryParse(j['expires_at'].toString()),
      buyerName: j['buyer_name']?.toString(),
      ref: j['ref']?.toString(),
      stopsRedeemed: (j['stops_redeemed'] as num?)?.toInt(),
      stopsTotal: (j['stops_total'] as num?)?.toInt(),
    );
  }
}

/// More than one pass per device, plus the last wallet payload for offline use.
class PassStore {
  PassStore._();
  static const _listKey = 'pass.saved.v1';
  static const _legacyKey = 'pass.lastToken'; // v A1: one token only
  static const _cachePrefix = 'pass.cache.';
  static const _max = 20;

  static Future<List<SavedPass>> list() async {
    final p = await SharedPreferences.getInstance();
    final out = <SavedPass>[];
    final raw = p.getString(_listKey);
    if (raw != null) {
      try {
        for (final j in jsonDecode(raw) as List) {
          final s = SavedPass.fromJson(j);
          if (s != null) out.add(s);
        }
      } catch (_) {}
    }
    final legacy = p.getString(_legacyKey);
    if (legacy != null) {
      if (!out.any((s) => s.token == legacy)) {
        out.add(SavedPass(token: legacy));
      }
      await _write(p, out);
      await p.remove(_legacyKey);
    }
    return out;
  }

  static Future<void> _write(SharedPreferences p, List<SavedPass> l) =>
      p.setString(_listKey, jsonEncode([for (final s in l) s.toJson()]));

  /// Newest first. Adding a token already known only refreshes its details.
  static Future<void> remember(SavedPass pass) async {
    final p = await SharedPreferences.getInstance();
    final l = await list();
    final i = l.indexWhere((s) => s.token == pass.token);
    if (i >= 0) {
      l[i] = l[i].merge(pass);
    } else {
      l.insert(0, pass);
    }
    await _write(p, l.take(_max).toList());
  }

  static Future<void> remove(String token) async {
    final p = await SharedPreferences.getInstance();
    final l = await list()
      ..removeWhere((s) => s.token == token);
    await _write(p, l);
    await p.remove('$_cachePrefix$token');
  }

  /// The raw `pass_wallet` answer, kept so the wallet opens with no signal.
  static Future<void> cacheWallet(String token, Map data) async =>
      (await SharedPreferences.getInstance()).setString(
        '$_cachePrefix$token',
        jsonEncode({'at': DateTime.now().toIso8601String(), 'data': data}),
      );

  static Future<Map?> cachedWallet(String token) async {
    final raw = (await SharedPreferences.getInstance()).getString(
      '$_cachePrefix$token',
    );
    if (raw == null) return null;
    try {
      final j = jsonDecode(raw);
      return j is Map && j['data'] is Map ? j['data'] as Map : null;
    } catch (_) {
      return null;
    }
  }

  /// Sign-out and account deletion leave nothing of the account behind.
  static Future<void> clearAll() async {
    final p = await SharedPreferences.getInstance();
    for (final k in p.getKeys().toList()) {
      if (k == _listKey || k == _legacyKey || k.startsWith(_cachePrefix)) {
        await p.remove(k);
      }
    }
  }
}
