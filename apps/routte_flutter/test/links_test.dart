import 'package:flutter_test/flutter_test.dart';
import 'package:routte_flutter/core/links.dart';

void main() {
  test('wallet token from universal links and the custom scheme', () {
    expect(
      walletTokenFromUri(Uri.parse('https://routte.to/pass/w/abc123')),
      'abc123',
    );
    expect(
      walletTokenFromUri(
        Uri.parse('https://routte.to/th/pass/w/abc123?paid=1'),
      ),
      'abc123',
    );
    expect(
      walletTokenFromUri(Uri.parse('https://www.routte.to/en/pass/w/abc123')),
      'abc123',
    );
    expect(
      walletTokenFromUri(Uri.parse('to.routte.app://pass/w/abc123')),
      'abc123',
    );
    expect(walletTokenFromUri(Uri.parse('routte://pass/w/abc123')), 'abc123');
    expect(
      walletTokenFromUri(Uri.parse('routte://pass/w/abc123?lang=th')),
      'abc123',
    );
    expect(
      walletTokenFromUri(
        Uri.parse('https://routte.to/pass/phuket-old-town-slow'),
      ),
      isNull,
    ); // sales page stays web
    expect(
      walletTokenFromUri(Uri.parse('routte://home')),
      isNull,
    ); // auth callback
  });
}
