import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

// Labels that arrive as English words from outside the app (Google place types,
// the engine's mood tags, its dayparts), shown to a Thai member. Same tables as
// src/lib/labels.ts; anything else falls back to the original, which beats a
// wrong translation.
const _categoryTh = {
  'cafe': 'คาเฟ่',
  'coffee shop': 'ร้านกาแฟ',
  'coffee': 'กาแฟ',
  'tea house': 'ร้านชา',
  'bakery': 'เบเกอรี่',
  'restaurant': 'ร้านอาหาร',
  'thai restaurant': 'ร้านอาหารไทย',
  'noodle shop': 'ร้านก๋วยเตี๋ยว',
  'street food': 'สตรีทฟู้ด',
  'food': 'ของกิน',
  'dessert shop': 'ร้านของหวาน',
  'ice cream shop': 'ร้านไอศกรีม',
  'vegetarian restaurant': 'ร้านมังสวิรัติ',
  'bar': 'บาร์',
  'pub': 'ผับ',
  'cocktail bar': 'ค็อกเทลบาร์',
  'wine bar': 'ไวน์บาร์',
  'night club': 'ไนต์คลับ',
  'live music venue': 'ร้านดนตรีสด',
  'buddhist temple': 'วัด',
  'temple': 'วัด',
  'place of worship': 'ศาสนสถาน',
  'hindu temple': 'วัดฮินดู',
  'church': 'โบสถ์',
  'mosque': 'มัสยิด',
  'landmark': 'สถานที่สำคัญ',
  'historical landmark': 'โบราณสถาน',
  'monument': 'อนุสาวรีย์',
  'museum': 'พิพิธภัณฑ์',
  'art gallery': 'แกลเลอรี่',
  'art shop': 'ร้านงานศิลป์',
  'market': 'ตลาด',
  'night market': 'ตลาดกลางคืน',
  'flea market': 'ตลาดนัด',
  'shopping mall': 'ห้าง',
  'bookshop': 'ร้านหนังสือ',
  'book store': 'ร้านหนังสือ',
  'park': 'สวน',
  'garden': 'สวน',
  'botanical garden': 'สวนพฤกษศาสตร์',
  'viewpoint': 'จุดชมวิว',
  'scenic point': 'จุดชมวิว',
  'waterfall': 'น้ำตก',
  'lake': 'ทะเลสาบ',
  'hiking area': 'เส้นทางเดินป่า',
  'tourist attraction': 'สถานที่ท่องเที่ยว',
  'attraction': 'สถานที่ท่องเที่ยว',
  'zoo': 'สวนสัตว์',
  'spa': 'สปา',
  'massage': 'ร้านนวด',
  'wellness': 'สุขภาพ',
  'hotel': 'โรงแรม',
  'hostel': 'โฮสเทล',
  'craft': 'งานฝีมือ',
  'craft shop': 'ร้านงานฝีมือ',
  'craft studio': 'สตูดิโองานฝีมือ',
  'pottery': 'เครื่องปั้นดินเผา',
  'workshop': 'เวิร์กช็อป',
  'cooking class': 'คลาสทำอาหาร',
  'commercial': 'ร้าน',
  'public': 'สถานที่',
  'culture': 'วัฒนธรรม',
  'nature': 'ธรรมชาติ',
  'night': 'กลางคืน',
  'activity': 'กิจกรรม',
  'activities': 'กิจกรรม',
  'places': 'สถานที่',
};
const _daypartTh = {
  'morning': 'เช้า',
  'afternoon': 'บ่าย',
  'evening': 'เย็น',
  'night': 'กลางคืน',
  'sunset': 'พระอาทิตย์ตก',
};

String _norm(String s) =>
    s.trim().toLowerCase().replaceAll(RegExp(r'[_-]+'), ' ');

String categoryLabel(BuildContext c, String? raw) {
  if (raw == null || raw.isEmpty) return '';
  if (I18nScope.of(c).lang != 'th') return raw;
  final k = _norm(raw);
  return _categoryTh[k] ??
      _categoryTh[k.replaceFirst(RegExp(r's$'), '')] ??
      raw;
}

String daypartLabel(BuildContext c, String? raw) {
  if (raw == null || raw.isEmpty) return '';
  return I18nScope.of(c).lang == 'th' ? (_daypartTh[_norm(raw)] ?? raw) : raw;
}

/// Minutes → "4h 15m" / "4 ชม. 15 นาที".
String durationLabel(BuildContext c, int mins) {
  if (mins <= 0) return '—';
  final h = mins ~/ 60, m = mins % 60;
  if (I18nScope.of(c).lang == 'th') {
    return h > 0 ? '$h ชม.${m > 0 ? ' $m นาที' : ''}' : '$m นาที';
  }
  return h > 0 ? '${h}h${m > 0 ? ' ${m}m' : ''}' : '${m}m';
}

const _monthsEn = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const _monthsTh = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

/// The engine stamps the route with an en-US date string ("December 3, 2026").
String routeDateLabel(BuildContext c, String? raw) {
  var d = raw == null ? null : DateTime.tryParse(raw);
  d ??= raw == null ? null : _parseUs(raw);
  d ??= DateTime.now();
  final th = I18nScope.of(c).lang == 'th';
  return th
      ? '${d.day} ${_monthsTh[d.month - 1]} ${d.year + 543}'
      : '${d.day} ${_monthsEn[d.month - 1]} ${d.year}';
}

DateTime? _parseUs(String s) {
  final m = RegExp(r'([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})').firstMatch(s);
  if (m == null) return null;
  final i = _monthsEn.indexWhere(
    (e) => e.toLowerCase().startsWith(m[1]!.toLowerCase().substring(0, 3)),
  );
  if (i < 0) return null;
  return DateTime(int.parse(m[3]!), i + 1, int.parse(m[2]!));
}

/// "Phuket, Thailand" → "ภูเก็ต" in Thai, "Phuket" in English.
String cityDisplayName(BuildContext c, String? city) {
  if (city == null || city.isEmpty) return '';
  final base = city.split(',').first.trim();
  if (I18nScope.of(c).lang != 'th') return base;
  const th = {
    'chiang mai': 'เชียงใหม่',
    'bangkok': 'กรุงเทพฯ',
    'phuket': 'ภูเก็ต',
    'phuket old town': 'ย่านเมืองเก่าภูเก็ต',
    'lampang': 'ลำปาง',
    'krabi': 'กระบี่',
    'pai': 'ปาย',
  };
  return th[base.toLowerCase()] ?? base;
}
