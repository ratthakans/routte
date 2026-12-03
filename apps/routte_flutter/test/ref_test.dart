import 'package:flutter_test/flutter_test.dart';
import 'package:routte_flutter/core/ref.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test(
    'ref is captured with the web rule and rides on the route link',
    () async {
      SharedPreferences.setMockInitialValues({});
      await PassRef.capture(
        Uri.parse('https://routte.to/pass/w/abc?ref=Hotel-Demo'),
      );
      expect(await PassRef.current(), 'hotel-demo');
      // A bad value never replaces a good one.
      await PassRef.capture(Uri.parse('routte://pass/w/abc?ref=%3Cscript%3E'));
      expect(await PassRef.current(), 'hotel-demo');
      expect(
        PassRef.routeUrl('th', 'phuket-old-town-slow', 'hotel-demo').toString(),
        'https://routte.to/th/pass/phuket-old-town-slow?ref=hotel-demo',
      );
      expect(
        PassRef.routeUrl('en', 'a', null).toString(),
        'https://routte.to/en/pass/a',
      );
    },
  );
}
