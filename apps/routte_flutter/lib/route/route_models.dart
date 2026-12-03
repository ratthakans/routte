/// A stop and a route as the edge functions return them. The raw map is kept
/// whole: recompute-route echoes each stop back, so nothing the server sent may
/// be dropped on the way through.
class RStop {
  RStop(this.j);
  final Map<String, dynamic> j;

  String? _s(String k) {
    final v = j[k];
    return v is String && v.trim().isNotEmpty ? v : null;
  }

  double? _d(String k) => j[k] is num ? (j[k] as num).toDouble() : null;
  int? _i(String k) => j[k] is num ? (j[k] as num).round() : null;

  String get id => _s('id') ?? placeId ?? name;
  String get name => _s('name') ?? '';
  String get time => _s('time') ?? '';
  String get category => _s('category') ?? '';
  String get distance => _s('distance') ?? '';
  String? get placeId => _s('placeId');
  String? get dbId => _s('dbId');
  double? get lat => _d('lat');
  double? get lng => _d('lng');
  String? get photoUrl => _s('photoUrl');
  String? get address => _s('address');
  int? get dwellMinutes => _i('dwellMinutes');
  bool get isHero => j['routeCategory'] == 'hero';
  bool get commercial => j['type'] == 'commercial';
  String? get trustLevel => _s('trustLevel');
  String? get chapterTitle => _s('chapterTitle');
  String? get narrativeBridge => _s('narrativeBridge');
  bool? get openNow => j['openNow'] is bool ? j['openNow'] as bool : null;
  int? get closesInMin => _i('closesInMin');
  String? get story => _s('story');
  String? get storySource => _s('storySource');
  String? get hostName => _s('hostName');
  String? get hostRole => _s('hostRole');
  String? get why => _s('why');
  String? get bestMoment => _s('bestMoment');
  String? get orderThis => _s('orderThis');
  String? get insiderTip => _s('insiderTip');
  String? get avoidWhen => _s('avoidWhen');
  String? get description => _s('description');
  String? get openingHours => _s('openingHours');
  String? get affiliateUrl => _s('affiliateUrl');
  String? get affiliateLabel => _s('affiliateLabel');
  int? get confirmedBy => _i('confirmedBy');
  List<String> get highlights => j['highlights'] is List
      ? (j['highlights'] as List).map((e) => '$e').toList()
      : const [];
  List<Map<String, dynamic>> get live => j['live'] is List
      ? (j['live'] as List)
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList()
      : const [];
  Map<String, dynamic>? get facts =>
      j['facts'] is Map ? Map<String, dynamic>.from(j['facts'] as Map) : null;

  RStop patch(Map<String, dynamic> p) => RStop({...j, ...p});
}

class RRoute {
  RRoute(this.j);
  final Map<String, dynamic> j;

  String get id => (j['id'] ?? '').toString();
  String get name => (j['name'] ?? '').toString();
  String get concept => (j['concept'] ?? '').toString();
  String get city => (j['city'] ?? '').toString();
  String get date => (j['date'] ?? '').toString();
  String get totalDistance => (j['totalDistance'] ?? '').toString();
  String? get transport => j['transport'] as String?;
  String? get daypart => j['daypart'] as String?;
  String? get openingLine => _nz(j['openingLine']);
  String? get closingLine => _nz(j['closingLine']);
  String? get persona => _nz(j['persona']);
  bool get writing => j['_writing'] == true;
  Map<String, dynamic>? get center =>
      j['center'] is Map ? Map<String, dynamic>.from(j['center'] as Map) : null;
  List<RStop> get stops => j['stops'] is List
      ? (j['stops'] as List)
            .whereType<Map>()
            .map((e) => RStop(Map<String, dynamic>.from(e)))
            .toList()
      : const [];

  static String? _nz(dynamic v) =>
      v is String && v.trim().isNotEmpty ? v : null;

  RRoute patch(Map<String, dynamic> p) => RRoute({...j, ...p});
  RRoute withStops(List<RStop> s) =>
      RRoute({...j, 'stops': s.map((e) => e.j).toList()});

  int get totalDwell => stops.fold(0, (a, s) => a + (s.dwellMinutes ?? 0));
}
