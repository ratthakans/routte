import 'package:supabase_flutter/supabase_flutter.dart';

import '../today/pass_models.dart';
import 'money_models.dart';

/// Why `merchant_set_payout_account` refused.
enum AccountError { notStaff, ownerRequired, network, unknown }

class AccountException implements Exception {
  const AccountException(this.error);
  final AccountError error;
}

abstract class MoneySource {
  /// This venue's payout lines (earnings and clawbacks).
  Future<List<PayoutLine>> lines(String poiId);

  /// Redemptions between two Bangkok dates (`merchant_pass_history`).
  Future<List<PassRedemption>> history(String poiId, DateTime from, DateTime to);

  /// Menu names for the stops at this venue; empty if unavailable (nice to have).
  Future<Map<String, StopLabel>> stopLabels(String poiId);

  Future<PayoutAccount?> account(String poiId);

  /// Staff of the venue only; throws [AccountException].
  Future<void> saveAccount(String poiId, PayoutAccount account);
}

String isoDay(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

class SupabaseMoneySource implements MoneySource {
  SupabaseMoneySource(this._client);
  final SupabaseClient _client;

  @override
  Future<List<PayoutLine>> lines(String poiId) async {
    final rows = await _client
        .from('payout_lines')
        .select('payout_run_id,stop_id,amount_satang,kind,created_at,payout_runs(period_start,period_end,status,paid_at)')
        .eq('payee_kind', 'merchant')
        .eq('payee_id', poiId)
        .order('created_at', ascending: false)
        .limit(2000);
    return rows.map((r) => PayoutLine.fromJson(Map<String, dynamic>.from(r))).toList();
  }

  @override
  Future<List<PassRedemption>> history(String poiId, DateTime from, DateTime to) async {
    final data = await _client.rpc('merchant_pass_history', params: {'p_poi_id': poiId, 'p_from': isoDay(from), 'p_to': isoDay(to)});
    return ((data as List?) ?? const []).map((e) => PassRedemption.fromJson(Map<String, dynamic>.from(e as Map))).toList();
  }

  @override
  Future<Map<String, StopLabel>> stopLabels(String poiId) async {
    try {
      final rows = await _client.from('pass_route_stops').select('id,menu_th,menu_en').eq('poi_id', poiId);
      return {for (final r in rows) '${r['id']}': StopLabel(menuTh: '${r['menu_th'] ?? ''}', menuEn: '${r['menu_en'] ?? ''}')};
    } catch (_) {
      return const {};
    }
  }

  @override
  Future<PayoutAccount?> account(String poiId) async {
    final r = await _client.from('poi_payout_accounts').select('bank,account_name,account_no,tax_id').eq('poi_id', poiId).maybeSingle();
    if (r == null) return null;
    return PayoutAccount(
      bank: '${r['bank'] ?? ''}',
      accountName: '${r['account_name'] ?? ''}',
      accountNo: '${r['account_no'] ?? ''}',
      taxId: r['tax_id'] as String?,
    );
  }

  @override
  Future<void> saveAccount(String poiId, PayoutAccount a) async {
    try {
      await _client.rpc('merchant_set_payout_account', params: {
        'p_poi_id': poiId,
        'p_bank': a.bank,
        'p_account_name': a.accountName,
        'p_account_no': a.accountNo,
        'p_tax_id': a.taxId,
      }).timeout(const Duration(seconds: 20));
    } on PostgrestException catch (e) {
      throw AccountException(switch (e.message) {
        'owner_required' => AccountError.ownerRequired,
        'not_staff' => AccountError.notStaff,
        _ => e.code == '42501' ? AccountError.notStaff : AccountError.unknown,
      });
    } catch (_) {
      throw const AccountException(AccountError.network);
    }
  }
}
