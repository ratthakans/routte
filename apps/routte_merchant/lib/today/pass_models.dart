/// Contract v2 shapes returned by `merchant_pass_today` (see supabase/migrations/20261204090000_route_pass_v2.sql).
/// The server sends no guest names — only counts, times and amounts.
class PassStop {
  const PassStop({
    required this.stopId,
    required this.routeSlug,
    required this.routeTitleTh,
    required this.routeTitleEn,
    required this.timeSlot,
    required this.menuTh,
    required this.menuEn,
    required this.merchantBudgetSatang,
  });

  final String stopId;
  final String routeSlug;
  final String routeTitleTh;
  final String routeTitleEn;
  final String? timeSlot; // 'HH:MM'
  final String menuTh;
  final String menuEn;
  final int merchantBudgetSatang;

  String menu(String lang) => lang == 'th' ? menuTh : menuEn;
  String routeTitle(String lang) => lang == 'th' ? routeTitleTh : routeTitleEn;

  factory PassStop.fromJson(Map<String, dynamic> j) => PassStop(
    stopId: '${j['stop_id']}',
    routeSlug: '${j['route_slug'] ?? ''}',
    routeTitleTh: '${j['route_title_th'] ?? ''}',
    routeTitleEn: '${j['route_title_en'] ?? ''}',
    timeSlot: j['time_slot'] as String?,
    menuTh: '${j['menu_th'] ?? ''}',
    menuEn: '${j['menu_en'] ?? ''}',
    merchantBudgetSatang: (j['merchant_budget_satang'] as num).toInt(),
  );

  Map<String, dynamic> toJson() => {
    'stop_id': stopId,
    'route_slug': routeSlug,
    'route_title_th': routeTitleTh,
    'route_title_en': routeTitleEn,
    'time_slot': timeSlot,
    'menu_th': menuTh,
    'menu_en': menuEn,
    'merchant_budget_satang': merchantBudgetSatang,
  };
}

class PassRedemption {
  const PassRedemption({
    required this.id,
    required this.stopId,
    required this.redeemedAt,
    required this.merchantBudgetSatang,
    this.voided = false,
  });

  final String id;
  final String stopId;
  final DateTime redeemedAt;
  final int merchantBudgetSatang;

  /// Only `merchant_pass_history` returns a status; a voided one doesn't count.
  final bool voided;

  factory PassRedemption.fromJson(Map<String, dynamic> j) => PassRedemption(
    id: '${j['id']}',
    stopId: '${j['stop_id']}',
    redeemedAt: DateTime.parse('${j['redeemed_at']}'),
    merchantBudgetSatang: (j['merchant_budget_satang'] as num).toInt(),
    voided: j['status'] == 'voided',
  );

  Map<String, dynamic> toJson() => {
    'id': id,
    'stop_id': stopId,
    'redeemed_at': redeemedAt.toUtc().toIso8601String(),
    'merchant_budget_satang': merchantBudgetSatang,
  };
}

class PassToday {
  const PassToday({
    required this.stops,
    required this.activePasses,
    required this.redeemedToday,
  });

  final List<PassStop> stops;

  /// Paid, unexpired passes with this venue as a stop that haven't redeemed it
  /// yet. A pass is valid 30 days and the guest picks no date, so this is
  /// "still to come", never "expected today".
  final int activePasses;
  final List<PassRedemption> redeemedToday;

  int get todayBudgetSatang =>
      redeemedToday.fold(0, (n, r) => n + r.merchantBudgetSatang);

  PassStop? stopById(String id) {
    for (final s in stops) {
      if (s.stopId == id) return s;
    }
    return null;
  }

  factory PassToday.fromJson(Map<String, dynamic> j) => PassToday(
    stops: ((j['stops'] as List?) ?? const [])
        .map((e) => PassStop.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList(),
    activePasses: ((j['active_passes'] ?? 0) as num).toInt(),
    redeemedToday: ((j['redeemed_today'] as List?) ?? const [])
        .map((e) => PassRedemption.fromJson(Map<String, dynamic>.from(e as Map)))
        .toList(),
  );

  Map<String, dynamic> toJson() => {
    'stops': stops.map((s) => s.toJson()).toList(),
    'active_passes': activePasses,
    'redeemed_today': redeemedToday.map((r) => r.toJson()).toList(),
  };
}
