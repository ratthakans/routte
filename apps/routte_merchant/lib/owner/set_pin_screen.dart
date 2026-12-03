import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import 'owner_access.dart';
import 'owner_backend.dart';

/// Set, change or replace a forgotten owner PIN. It asks for the account
/// password, so a staff member holding the signed-in phone can't do it.
class SetPinScreen extends StatefulWidget {
  const SetPinScreen({super.key, required this.access});
  final OwnerAccess access;
  @override
  State<SetPinScreen> createState() => _SetPinScreenState();
}

class _SetPinScreenState extends State<SetPinScreen> {
  final _form = GlobalKey<FormState>();
  final _password = TextEditingController();
  final _pin = TextEditingController();
  final _again = TextEditingController();
  bool _busy = false;
  OwnerError? _error;

  @override
  void dispose() {
    _password.dispose();
    _pin.dispose();
    _again.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_busy || !_form.currentState!.validate()) return;
    setState(() { _busy = true; _error = null; });
    try {
      await widget.access.setPin(_password.text, _pin.text);
      if (mounted) Navigator.of(context).pop(true);
    } on OwnerException catch (e) {
      if (mounted) setState(() { _error = e.error; _busy = false; });
    } catch (_) {
      if (mounted) setState(() { _error = OwnerError.unknown; _busy = false; });
    }
  }

  Widget _pinField(TextEditingController c, String label, String? Function(String?) validator) => TextFormField(
    controller: c,
    obscureText: true,
    keyboardType: TextInputType.number,
    textInputAction: TextInputAction.next,
    inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
    style: rtText(context, family: RTFont.mono, size: 20, letterSpacing: 6, latinOnly: true),
    validator: validator,
    decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(context.tr('owner.setTitle'))),
    body: SafeArea(
      child: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(context.tr('owner.setIntro'), style: rtText(context, size: 15, color: RT.mutedForeground, height: 1.4)),
            const SizedBox(height: 16),
            TextFormField(
              controller: _password,
              obscureText: true,
              autocorrect: false,
              enableSuggestions: false,
              autofillHints: const [AutofillHints.password],
              textInputAction: TextInputAction.next,
              style: rtText(context, size: 16),
              validator: (v) => (v ?? '').isEmpty ? context.tr('money.account.required') : null,
              decoration: InputDecoration(labelText: context.tr('owner.password'), border: const OutlineInputBorder()),
            ),
            const SizedBox(height: 12),
            _pinField(_pin, context.tr('owner.newPin'), (v) => (v ?? '').length == 6 ? null : context.tr('owner.errors.badPin')),
            const SizedBox(height: 12),
            _pinField(_again, context.tr('owner.repeatPin'), (v) => v == _pin.text ? null : context.tr('owner.mismatch')),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(context.tr('owner.errors.${_error!.name}'), style: rtText(context, size: 15, color: const Color(0xFFF87171))),
            ],
            const SizedBox(height: 20),
            FilledButton(
              onPressed: _busy ? null : _save,
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)),
              child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5)) : Text(context.tr('owner.save')),
            ),
          ],
        ),
      ),
    ),
  );
}
