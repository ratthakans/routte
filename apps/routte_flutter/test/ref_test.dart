import 'package:flutter_test/flutter_test.dart';
import 'package:routte_flutter/core/ref.dart';
import 'package:routte_flutter/core/site.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  final day0 = DateTime.utc(2026, 12, 3);
  DateTime day(int n) => day0.add(Duration(days: n));
  Uri link(String ref) => Uri.parse('https://routte.to/pass/w/abc?ref=$ref');

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await (await SharedPreferences.getInstance()).clear();
  });

  test('first code wins inside the 30-day window', () async {
    await PassRef.capture(link('Hotel-Demo'), now: day0);
    await PassRef.capture(link('creator-b'), now: day(29));
    expect(await PassRef.current(now: day(30)), 'hotel-demo');
  });

  test('lapses after the window, then a new code counts', () async {
    await PassRef.capture(link('hotel-a'), now: day0);
    expect(await PassRef.current(now: day(31)), isNull);
    await PassRef.capture(link('creator-b'), now: day(31));
    expect(await PassRef.current(now: day(32)), 'creator-b');
  });

  test('a later link does not restart the window', () async {
    await PassRef.capture(link('hotel-a'), now: day0);
    await PassRef.capture(link('hotel-a'), now: day(20));
    expect(await PassRef.current(now: day(31)), isNull);
  });

  test('keeps a bare code stored by an earlier build', () async {
    await (await SharedPreferences.getInstance()).setString(
      'pass.ref',
      'hotel-a',
    );
    await PassRef.capture(link('creator-b'), now: day(5));
    expect(await PassRef.current(now: day(35)), 'hotel-a');
    expect(await PassRef.current(now: day(36)), isNull);
  });

  test('same code rule as the web', () async {
    await PassRef.capture(link('%3Cscript%3E'), now: day0);
    expect(await PassRef.current(now: day0), isNull);
    expect(PassRef.clean('a' * 50), 'a' * 40);
  });

  test('the buy and share links carry the first code', () async {
    await PassRef.capture(link('hotel-a'), now: day0);
    await PassRef.capture(link('creator-b'), now: day(1));
    final ref = await PassRef.current(now: day(2));
    expect(
      Site.passSales(ref).toString(),
      'https://routte.to/pass/phuket-old-town-slow?ref=hotel-a',
    );
    expect(
      PassRef.routeUrl('th', 'phuket-old-town-slow', ref).toString(),
      'https://routte.to/th/pass/phuket-old-town-slow?ref=hotel-a',
    );
    expect(
      PassRef.routeUrl('en', 'a', null).toString(),
      'https://routte.to/en/pass/a',
    );
  });
}
