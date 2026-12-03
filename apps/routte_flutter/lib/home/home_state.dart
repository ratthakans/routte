import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// The Home answers (same ids as useRouteStore): time, feeling, company, transport, city.
class HomeState extends ChangeNotifier {
  HomeState._(this._p)
    : time = _p.getString('home.time') ?? 'half',
      feeling = _p.getString('home.feeling'),
      social = _p.getString('home.social'),
      transport = _p.getString('home.transport') ?? 'walk',
      city = _p.getString('home.city') ?? 'Phuket, Thailand';

  final SharedPreferences _p;
  String time;
  String? feeling;
  String? social;
  String transport;
  String city;

  static const stopsFor = {'short': 3, 'half': 4, 'full': 6};
  static const cities = [
    ('Phuket, Thailand', 'ภูเก็ต', true),
    ('Chiang Mai, Thailand', 'เชียงใหม่', true),
  ];

  int get stops => stopsFor[time] ?? 4;
  bool get cityIsOpen => cities.any((c) => c.$1 == city && c.$3);

  String cityName(String lang) => label(city, lang);

  /// The area on show. The id stays "Phuket, Thailand" (what the route engine
  /// is asked for); the pilot is the Old Town, so that is what it is called.
  static String label(String id, String lang) {
    if (id == 'Phuket, Thailand') {
      return lang == 'th' ? 'ย่านเมืองเก่าภูเก็ต' : 'Phuket Old Town';
    }
    final c = cities.where((c) => c.$1 == id);
    return lang == 'th' && c.isNotEmpty
        ? c.first.$2
        : id.split(',').first.trim();
  }

  static Future<HomeState> load() async =>
      HomeState._(await SharedPreferences.getInstance());

  void _save(String k, String? v) {
    if (v == null) {
      _p.remove(k);
    } else {
      _p.setString(k, v);
    }
    notifyListeners();
  }

  void setTime(String v) {
    time = v;
    _save('home.time', v);
  }

  void setFeeling(String? v) {
    feeling = v;
    _save('home.feeling', v);
  }

  void setSocial(String? v) {
    social = v;
    _save('home.social', v);
  }

  void setTransport(String v) {
    transport = v;
    _save('home.transport', v);
  }

  void setCity(String v) {
    city = v;
    _save('home.city', v);
  }
}
