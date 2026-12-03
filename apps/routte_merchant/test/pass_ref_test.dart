import 'package:flutter_test/flutter_test.dart';
import 'package:routte_merchant/redeem/pass_ref.dart';
import 'package:routte_merchant/today/pass_source.dart';

void main() {
  test('accepts the 8-character ref however it is typed, or a full id', () {
    expect(normalizeRef('a1b2c3d4'), 'A1B2C3D4');
    expect(normalizeRef(' A1B2-C3D4 '), 'A1B2C3D4');
    expect(normalizeRef('123e4567-e89b-42d3-a456-426614174000'), '123E4567E89B42D3A456426614174000');
    expect(normalizeRef('A1B2C3'), isNull);
    expect(normalizeRef('A1B2C3D4E'), isNull);
    expect(normalizeRef('G1B2C3D4'), isNull);
    expect(normalizeRef(''), isNull);
  });

  test('a scan only counts when it is a pass ref — never a wallet link or other QR', () {
    expect(refFromScan('A1B2C3D4'), 'A1B2C3D4');
    expect(refFromScan('routte:pass:a1b2c3d4'), 'A1B2C3D4');
    expect(refFromScan('https://routte.to/pass/w/secrettoken'), isNull);
    expect(refFromScan('routte://pass/w/secrettoken'), isNull);
    expect(refFromScan('WIFI:S:cafe;P:deadbeef;;'), isNull);
  });

  test('maps the RPC error codes', () {
    expect(redeemErrorFrom('already_redeemed', 'P0001'), RedeemError.alreadyRedeemed);
    expect(redeemErrorFrom('wrong_venue', null), RedeemError.wrongVenue);
    expect(redeemErrorFrom('pass_not_found', null), RedeemError.notFound);
    expect(redeemErrorFrom('permission denied for function', '42501'), RedeemError.notStaff);
    expect(redeemErrorFrom('something odd', 'XX000'), RedeemError.unknown);
  });
}
