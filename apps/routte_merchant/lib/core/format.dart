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
