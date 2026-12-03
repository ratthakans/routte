import 'package:flutter_test/flutter_test.dart';
import 'package:routte_flutter/pass/pass_store.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test(
    'keeps several passes, newest first, and migrates the old single token',
    () async {
      SharedPreferences.setMockInitialValues({'pass.lastToken': 'old-token'});
      var l = await PassStore.list();
      expect(l.map((s) => s.token), ['old-token']);
      // The legacy key is gone once migrated.
      expect(
        (await SharedPreferences.getInstance()).getString('pass.lastToken'),
        isNull,
      );

      await PassStore.remember(SavedPass(token: 'b', titleEn: 'Second'));
      await PassStore.remember(
        SavedPass(token: 'old-token', titleTh: 'พาสเก่า'),
      );
      l = await PassStore.list();
      expect(l.map((s) => s.token), ['b', 'old-token']);
      expect(l.last.title('th'), 'พาสเก่า');

      await PassStore.remove('b');
      expect((await PassStore.list()).map((s) => s.token), ['old-token']);
    },
  );

  test(
    'caches the wallet payload per token and clears with the account',
    () async {
      SharedPreferences.setMockInitialValues({});
      expect(await PassStore.cachedWallet('t1'), isNull);
      await PassStore.cacheWallet('t1', {
        'route': {'area': 'Old Town'},
      });
      final c = await PassStore.cachedWallet('t1');
      expect((c!['route'] as Map)['area'], 'Old Town');
      await PassStore.remember(SavedPass(token: 't1'));
      await PassStore.clearAll();
      expect(await PassStore.cachedWallet('t1'), isNull);
      expect(await PassStore.list(), isEmpty);
    },
  );
}
