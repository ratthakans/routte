import 'package:flutter_test/flutter_test.dart';
import 'package:routte_merchant/core/format.dart';

void main() {
  test('formats integer satang once, without float drift', () {
    expect(formatBaht(129000), '฿1,290');
    expect(formatBaht(18000), '฿180');
    expect(formatBaht(122220), '฿1,222.20');
    expect(formatBaht(54), '฿0.54');
    expect(formatBaht(0), '฿0');
    expect(formatBaht(-18000), '−฿180');
    expect(formatBaht(100000000), '฿1,000,000');
  });

  test('shows Thailand 24-hour time whatever the phone zone', () {
    expect(formatBangkokTime(DateTime.utc(2026, 12, 2, 2, 12)), '09:12');
    expect(formatBangkokTime(DateTime.utc(2026, 12, 2, 18, 5)), '01:05');
  });
}
