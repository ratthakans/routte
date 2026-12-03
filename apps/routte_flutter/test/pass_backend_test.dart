import 'package:flutter_test/flutter_test.dart';
import 'package:routte_flutter/core/analytics.dart';
import 'package:routte_flutter/pass/pass_api.dart';
import 'package:routte_flutter/pass/pass_store.dart';

void main() {
  test('reads my_passes() rows as the contract lists them', () {
    final l = PassApi.parseMyPasses([
      {
        'wallet_token': 'tok',
        'title_en': 'Old Town',
        'title_th': 'เมืองเก่า',
        'status': 'refunded',
        'expires_at': '2027-01-01T00:00:00Z',
        'route_slug': 'phuket-old-town-slow',
        'stops_redeemed': 1,
        'stops_total': 4,
        'order_id': 'o',
        'ref': '3F9A1C7B',
        'buyer_name': 'Mali',
        'amount_satang': 129000,
      },
      {'title_en': 'no token, skipped'},
    ])!;
    expect(l, hasLength(1));
    final p = l.single;
    expect(p.token, 'tok');
    expect(p.title('th'), 'เมืองเก่า');
    expect(p.status, 'refunded');
    expect(p.ref, '3F9A1C7B');
    expect((p.stopsRedeemed, p.stopsTotal), (1, 4));
    expect(p.fromAccount, isTrue);
    final back = SavedPass.fromJson(p.toJson())!;
    expect((back.ref, back.stopsRedeemed, back.stopsTotal), ('3F9A1C7B', 1, 4));
    expect(PassApi.parseMyPasses({'error': 'x'}), isNull);
  });

  test('reads order.ref from pass_wallet, absent in older cached copies', () {
    Map data(Map order) => {
      'order': order,
      'route': {'title_en': 't', 'stops': []},
    };
    expect(
      PassApi.parseWallet(data({'ref': '3F9A1C7B'}), 'en')!.ref,
      '3F9A1C7B',
    );
    expect(PassApi.parseWallet(data({}), 'en')!.ref, isNull);
  });

  test('routes events the way track_pass_event accepts them', () {
    AnalyticsSink p(String e, {String? token, bool signedIn = false}) =>
        Analytics.plan(e, walletToken: token, signedIn: signedIn);
    expect(p('pass_buy_click'), AnalyticsSink.passRpc);
    expect(p('pass_redeemed'), AnalyticsSink.drop);
    expect(p('pass_redeemed', token: 'tok'), AnalyticsSink.passRpc);
    expect(p('pass_wallet_opened', token: 'mock-token'), AnalyticsSink.drop);
    expect(p('pass_recap_shared'), AnalyticsSink.drop);
    expect(p('pass_recap_shared', signedIn: true), AnalyticsSink.table);
  });
}
