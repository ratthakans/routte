/// Integer satang → "฿1,290" / "฿1,222.20". The one place money is formatted.
String formatBaht(int satang) {
  final neg = satang < 0;
  final abs = satang.abs();
  final whole = abs ~/ 100;
  final frac = abs % 100;
  final digits = whole.toString();
  final grouped = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) grouped.write(',');
    grouped.write(digits[i]);
  }
  final cents = frac == 0 ? '' : '.${frac.toString().padLeft(2, '0')}';
  return '${neg ? '−' : ''}฿$grouped$cents';
}

/// 24-hour clock in Thailand (UTC+7, no DST), whatever the phone's own zone.
String formatBangkokTime(DateTime t) {
  final b = t.toUtc().add(const Duration(hours: 7));
  String two(int n) => n.toString().padLeft(2, '0');
  return '${two(b.hour)}:${two(b.minute)}';
}

const _monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const _monthsTh = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/// The Bangkok calendar date of an instant, as a UTC midnight.
DateTime bangkokDay(DateTime t) {
  final b = t.toUtc().add(const Duration(hours: 7));
  return DateTime.utc(b.year, b.month, b.day);
}

/// "3 Dec" / "3 ธ.ค." for a calendar date (already Bangkok).
String formatDay(DateTime d, String lang) => '${d.day} ${(lang == 'th' ? _monthsTh : _monthsEn)[d.month - 1]}';

/// "1–14 Dec 2026" (Buddhist year in Thai) — never an ambiguous M/D/Y.
String formatRange(DateTime start, DateTime end, String lang) {
  final year = lang == 'th' ? end.year + 543 : end.year;
  final left = start.year == end.year && start.month == end.month ? '${start.day}' : formatDay(start, lang);
  return '$left–${formatDay(end, lang)} $year';
}
