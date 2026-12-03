import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;

import 'package:flutter/foundation.dart' show debugPrint;
import 'package:geolocator/geolocator.dart';
import 'package:routte_core/routte_core.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

/// A server state or a transport failure. [code] carries the server's
/// structured code (free_limit, no_pois, daily_limit…) so callers can branch.
class RouteApiError implements Exception {
  RouteApiError(this.message, {this.code});
  final String message;
  final String? code;
  @override
  String toString() => message;
}

/// Edge-function calls, same as src/lib/invokeFn.ts: a buffered invoke and an
/// NDJSON stream (generate-route sends the route first, the writing after).
class RouteApi {
  RouteApi._();

  static String get _fnBase => '${Config.supabaseUrl}/functions/v1';

  /// Streams one parsed JSON object per line. Returns how many were delivered.
  /// [onOpen] fires once the server has accepted the request — from then on a
  /// retry is a second generation, not a reconnection.
  static Future<int> stream(
    String name, {
    required Map<String, dynamic> body,
    required void Function(Map<String, dynamic>) onChunk,
    void Function()? onOpen,
    Duration timeout = const Duration(seconds: 75),
  }) async {
    final token =
        Supabase.instance.client.auth.currentSession?.accessToken ??
        Config.supabaseKey;
    final client = HttpClient()
      ..connectionTimeout = const Duration(seconds: 15);
    var count = 0;
    try {
      final req = await client.postUrl(Uri.parse('$_fnBase/$name'));
      req.headers
        ..set('Content-Type', 'application/json')
        ..set('apikey', Config.supabaseKey)
        ..set('Authorization', 'Bearer $token');
      req.add(utf8.encode(jsonEncode(body)));
      final res = await req.close().timeout(timeout);
      if (res.statusCode < 200 || res.statusCode >= 300) {
        Map<String, dynamic>? payload;
        try {
          final txt = await res.transform(utf8.decoder).join();
          final m = jsonDecode(txt);
          if (m is Map<String, dynamic>) payload = m;
        } catch (_) {}
        throw RouteApiError(
          (payload?['error'] ?? 'HTTP ${res.statusCode}').toString(),
          code: payload?['code']?.toString(),
        );
      }
      onOpen?.call();
      final lines = res
          .transform(utf8.decoder)
          .transform(const LineSplitter())
          .timeout(timeout);
      await for (final line in lines) {
        final t = line.trim();
        if (t.isEmpty) continue;
        try {
          final m = jsonDecode(t);
          if (m is Map<String, dynamic>) {
            onChunk(m);
            count++;
          }
        } catch (_) {
          // One malformed line must not kill a stream whose earlier lines were good.
        }
      }
      return count;
    } on TimeoutException {
      throw RouteApiError('Timed out');
    } finally {
      client.close(force: true);
    }
  }

  static Future<Map<String, dynamic>> invoke(
    String name,
    Map<String, dynamic> body, {
    Duration timeout = const Duration(seconds: 30),
  }) async {
    try {
      final r = await Supabase.instance.client.functions
          .invoke(name, body: body)
          .timeout(timeout);
      final d = r.data;
      if (d is Map<String, dynamic>) {
        if (d['error'] != null) {
          throw RouteApiError(
            d['error'].toString(),
            code: d['code']?.toString(),
          );
        }
        return d;
      }
      throw RouteApiError('Unexpected response');
    } on FunctionException catch (e) {
      final d = e.details;
      if (d is Map) {
        throw RouteApiError(
          (d['error'] ?? 'HTTP ${e.status}').toString(),
          code: d['code']?.toString(),
        );
      }
      throw RouteApiError('HTTP ${e.status}');
    } on TimeoutException {
      throw RouteApiError('Timed out');
    }
  }
}

// ── Photos ─────────────────────────────────────────────────────────────────

final _photoFn = '${Config.supabaseUrl}/functions/v1/place-photo';

/// Google Places photo URLs cannot be fetched directly (they need server auth
/// or a referrer-locked key); everything goes through our `place-photo` edge
/// function. Same rule as src/lib/photoUrl.ts.
String? resolvePhotoUrl(String? stored, {int width = 800}) {
  if (stored == null || stored.isEmpty) return null;
  if (stored.startsWith(_photoFn)) return stored;
  const gateway = 'https://connector-gateway.lovable.dev/google_maps/';
  const direct = 'https://places.googleapis.com/';
  String? path;
  if (stored.startsWith(gateway)) {
    path = stored.substring(gateway.length);
  } else if (stored.startsWith(direct)) {
    path = Uri.parse(stored).path.replaceFirst(RegExp(r'^/'), '');
  } else {
    return stored; // user-uploaded or already proxied
  }
  path = path
      .replaceFirst(RegExp(r'^places/v1/'), '')
      .replaceFirst(RegExp(r'^v1/'), '')
      .replaceFirst(RegExp(r'/media.*$'), '');
  if (!RegExp(r'^places/[^/]+/photos/[^/]+').hasMatch(path)) return null;
  return '$_photoFn?name=${Uri.encodeQueryComponent(path)}&w=$width';
}

// ── Maps links ─────────────────────────────────────────────────────────────

/// Turn-by-turn to a destination. Coordinates win — a name can resolve elsewhere.
Future<void> navigateTo({double? lat, double? lng, String? label}) async {
  Uri? u;
  if (lat != null && lng != null) {
    u = Uri.parse(
      'https://www.google.com/maps/dir/?api=1&destination=$lat,$lng',
    );
  } else if (label != null) {
    u = Uri.parse(
      'https://www.google.com/maps/dir/?api=1&destination=${Uri.encodeComponent(label)}',
    );
  }
  if (u != null) {
    await launchUrl(u, mode: LaunchMode.externalApplication);
  }
}

// ── Where am I ─────────────────────────────────────────────────────────────

class LatLng2 {
  const LatLng2(this.lat, this.lng);
  final double lat, lng;
}

double distanceMeters(LatLng2 a, LatLng2 b) {
  const r = 6371000.0;
  double rad(double d) => d * math.pi / 180;
  final dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  final h =
      math.pow(math.sin(dLat / 2), 2) +
      math.cos(rad(a.lat)) *
          math.cos(rad(b.lat)) *
          math.pow(math.sin(dLng / 2), 2);
  return 2 * r * math.asin(math.sqrt(h));
}

/// Walking pace ~ 4.8 km/h, bike ~ 14, motorbike ~ 25, car ~ 22 in town.
int etaMinutes(double metres, String mode) {
  final kmh = switch (mode) {
    'bike' => 14.0,
    'motorbike' => 25.0,
    'car' => 22.0,
    _ => 4.8,
  };
  return math.max(1, (metres / 1000 / kmh * 60).round());
}

/// Parses "1.2 km" / "350 m" (the server's distance strings) to metres.
double parseDistanceMeters(String s) {
  final m = RegExp(r'([\d.]+)\s*(km|m)\b', caseSensitive: false).firstMatch(s);
  if (m == null) return 0;
  final v = double.tryParse(m[1]!) ?? 0;
  return m[2]!.toLowerCase() == 'km' ? v * 1000 : v;
}

/// Reads a position only if the app is already allowed to (never prompts).
Future<LatLng2?> quietPosition({
  Duration timeout = const Duration(milliseconds: 2500),
}) async {
  try {
    final perm = await Geolocator.checkPermission();
    if (perm != LocationPermission.always &&
        perm != LocationPermission.whileInUse) {
      return null;
    }
    final p = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.low),
    ).timeout(timeout);
    return LatLng2(p.latitude, p.longitude);
  } catch (e) {
    debugPrint('quietPosition: $e');
    return null;
  }
}

/// Asks (once) and reads. Null when refused or unavailable.
Future<LatLng2?> askPosition() async {
  try {
    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) {
      perm = await Geolocator.requestPermission();
    }
    if (perm == LocationPermission.denied ||
        perm == LocationPermission.deniedForever) {
      return null;
    }
    final p = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high),
    ).timeout(const Duration(seconds: 12));
    return LatLng2(p.latitude, p.longitude);
  } catch (_) {
    return null;
  }
}

const _cityCentres = {
  'phuket': LatLng2(7.8847, 98.3883),
  'chiang mai': LatLng2(18.7883, 98.9853),
};

/// A walking day should begin where the traveller is, not at the city centre —
/// but only when they are inside the city they asked for (within ~12 km).
Future<LatLng2?> walkStart(String location) async {
  final l = location.toLowerCase();
  final key = _cityCentres.keys.where(l.contains).firstOrNull;
  if (key == null) return null;
  final here = await quietPosition();
  if (here == null) return null;
  return distanceMeters(here, _cityCentres[key]!) <= 12000 ? here : null;
}
