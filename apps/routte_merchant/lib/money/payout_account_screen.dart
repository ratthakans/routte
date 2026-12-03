import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import 'money_models.dart';
import 'money_source.dart';

/// Where Routte pays this venue (bank transfer). Saved through
/// `merchant_set_payout_account` — venue staff only.
class PayoutAccountScreen extends StatefulWidget {
  const PayoutAccountScreen({super.key, required this.poiId, required this.source, this.current});
  final String poiId;
  final MoneySource source;
  final PayoutAccount? current;

  @override
  State<PayoutAccountScreen> createState() => _PayoutAccountScreenState();
}

class _PayoutAccountScreenState extends State<PayoutAccountScreen> {
  final _form = GlobalKey<FormState>();
  late final _bank = TextEditingController(text: widget.current?.bank ?? '');
  late final _name = TextEditingController(text: widget.current?.accountName ?? '');
  late final _no = TextEditingController(text: widget.current?.accountNo ?? '');
  late final _tax = TextEditingController(text: widget.current?.taxId ?? '');
  bool _busy = false;
  AccountError? _error;

  @override
  void dispose() {
    for (final c in [_bank, _name, _no, _tax]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy || !_form.currentState!.validate()) return;
    setState(() { _busy = true; _error = null; });
    try {
      final tax = _tax.text.trim();
      await widget.source.saveAccount(widget.poiId, PayoutAccount(
        bank: _bank.text.trim(), accountName: _name.text.trim(), accountNo: _no.text.trim(), taxId: tax.isEmpty ? null : tax));
      if (mounted) Navigator.of(context).pop(true);
    } on AccountException catch (e) {
      if (mounted) setState(() { _error = e.error; _busy = false; });
    } catch (_) {
      if (mounted) setState(() { _error = AccountError.unknown; _busy = false; });
    }
  }

  String? _required(String? v) => (v ?? '').trim().isEmpty ? context.tr('money.account.required') : null;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(context.tr('money.account.title'))),
      body: SafeArea(
        child: Form(
          key: _form,
          child: ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Text(context.tr('money.account.intro'), style: rtText(context, size: 15, color: RT.mutedForeground, height: 1.4)),
              const SizedBox(height: 16),
              TextFormField(controller: _bank, textInputAction: TextInputAction.next, style: rtText(context, size: 16), validator: _required,
                  decoration: InputDecoration(labelText: context.tr('money.account.bank'), border: const OutlineInputBorder())),
              const SizedBox(height: 12),
              TextFormField(controller: _name, textInputAction: TextInputAction.next, textCapitalization: TextCapitalization.words, style: rtText(context, size: 16), validator: _required,
                  decoration: InputDecoration(labelText: context.tr('money.account.name'), border: const OutlineInputBorder())),
              const SizedBox(height: 12),
              TextFormField(
                controller: _no, keyboardType: TextInputType.number, textInputAction: TextInputAction.next, style: rtText(context, family: RTFont.mono, size: 18),
                inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9\- ]')), LengthLimitingTextInputFormatter(24)],
                validator: (v) {
                  final digits = (v ?? '').replaceAll(RegExp(r'\D'), '');
                  return digits.length < 6 || digits.length > 20 ? context.tr('money.account.badNumber') : null;
                },
                decoration: InputDecoration(labelText: context.tr('money.account.number'), border: const OutlineInputBorder()),
              ),
              const SizedBox(height: 12),
              TextFormField(controller: _tax, textInputAction: TextInputAction.done, style: rtText(context, size: 16), onFieldSubmitted: (_) => _save(),
                  decoration: InputDecoration(labelText: context.tr('money.account.taxId'), border: const OutlineInputBorder())),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(context.tr('money.account.errors.${_error!.name}'), style: rtText(context, size: 15, color: const Color(0xFFF87171))),
              ],
              const SizedBox(height: 20),
              FilledButton(
                onPressed: _busy ? null : _save,
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)),
                child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5)) : Text(context.tr('money.account.save')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
