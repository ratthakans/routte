import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import 'owner_access.dart';
import 'owner_backend.dart';
import 'set_pin_screen.dart';

/// Shows [child] only to the owner; staff see the PIN prompt instead.
class OwnerGate extends StatelessWidget {
  const OwnerGate({super.key, required this.access, required this.child});
  final OwnerAccess access;
  final WidgetBuilder child;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: access,
    builder: (context, _) => access.isOpen ? child(context) : _OwnerLock(access: access),
  );
}

class _OwnerLock extends StatefulWidget {
  const _OwnerLock({required this.access});
  final OwnerAccess access;
  @override
  State<_OwnerLock> createState() => _OwnerLockState();
}

class _OwnerLockState extends State<_OwnerLock> {
  @override
  Widget build(BuildContext context) {
    final a = widget.access;
    return Scaffold(
      appBar: Navigator.of(context).canPop() ? AppBar() : null,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 32, vertical: 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.admin_panel_settings_outlined, size: 52, color: RT.accent),
                const SizedBox(height: 12),
                Text(context.tr('owner.title'), textAlign: TextAlign.center, style: rtText(context, family: RTFont.display, size: 22, weight: FontWeight.w700)),
                const SizedBox(height: 8),
                if (a.unknown) ...[
                  Text(context.tr('owner.unknown'), textAlign: TextAlign.center, style: rtText(context, size: 15, color: RT.mutedForeground)),
                  const SizedBox(height: 20),
                  FilledButton(onPressed: a.refresh, style: FilledButton.styleFrom(minimumSize: const Size(200, 52)), child: Text(context.tr('shared.retry'))),
                ] else ...[
                  Text(context.tr('owner.body'), textAlign: TextAlign.center, style: rtText(context, size: 15, color: RT.mutedForeground, height: 1.4)),
                  const SizedBox(height: 20),
                  PinEntry(access: a),
                  if (a.biometricEnabled) ...[
                    const SizedBox(height: 8),
                    OutlinedButton.icon(
                      onPressed: () => a.unlockWithBiometric(context.tr('owner.reason')),
                      icon: const Icon(Icons.face_outlined),
                      label: Text(context.tr('owner.useFace')),
                      style: OutlinedButton.styleFrom(minimumSize: const Size(260, 52), foregroundColor: RT.foreground),
                    ),
                  ],
                  const SizedBox(height: 8),
                  TextButton(
                    onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => SetPinScreen(access: a))),
                    style: TextButton.styleFrom(minimumSize: const Size(260, 48)),
                    child: Text(context.tr('owner.forgot')),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Six digits and an Unlock button; used by the gate and the bank-details prompt.
class PinEntry extends StatefulWidget {
  const PinEntry({super.key, required this.access, this.onUnlocked});
  final OwnerAccess access;
  final VoidCallback? onUnlocked;
  @override
  State<PinEntry> createState() => _PinEntryState();
}

class _PinEntryState extends State<PinEntry> {
  final _pin = TextEditingController();
  bool _busy = false;
  OwnerError? _error;

  @override
  void dispose() {
    _pin.dispose();
    super.dispose();
  }

  Future<void> _go() async {
    if (_busy || _pin.text.length != 6) return;
    setState(() { _busy = true; _error = null; });
    final done = widget.onUnlocked;
    try {
      await widget.access.unlockWithPin(_pin.text);
      done?.call();
    } on OwnerException catch (e) {
      if (mounted) setState(() { _error = e.error; _pin.clear(); });
    } catch (_) {
      if (mounted) setState(() => _error = OwnerError.unknown);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => SizedBox(
    width: 260,
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        TextField(
          controller: _pin,
          obscureText: true,
          keyboardType: TextInputType.number,
          textAlign: TextAlign.center,
          autocorrect: false,
          enableSuggestions: false,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
          style: rtText(context, family: RTFont.mono, size: 28, letterSpacing: 8, latinOnly: true),
          onChanged: (v) {
            setState(() => _error = null);
            if (v.length == 6) _go();
          },
          decoration: InputDecoration(labelText: context.tr('owner.pin'), border: const OutlineInputBorder()),
        ),
        if (_error != null) ...[
          const SizedBox(height: 8),
          Text(context.tr('owner.errors.${_error!.name}'), textAlign: TextAlign.center, style: rtText(context, size: 15, color: const Color(0xFFF87171))),
        ],
        const SizedBox(height: 12),
        FilledButton(
          onPressed: _busy || _pin.text.length != 6 ? null : _go,
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
          child: _busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.5)) : Text(context.tr('owner.unlock')),
        ),
      ],
    ),
  );
}
