import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import '../core/format.dart';
import '../today/pass_models.dart';
import '../today/pass_source.dart';
import '../today/today_controller.dart';
import 'pass_ref.dart';

/// Opens the camera and returns the ref it read, or null if staff backed out.
typedef ScanForRef = Future<String?> Function(BuildContext context);

/// The fallback when the guest's phone fails: staff type or scan the pass ref
/// and this venue's stop is redeemed (`merchant_pass_redeem`). It is a real,
/// paid redemption, so it is confirmed once before sending.
class RedeemScreen extends StatefulWidget {
  const RedeemScreen({super.key, required this.poiId, required this.source, required this.controller, required this.scan});
  final String poiId;
  final PassSource source;
  final TodayController controller;
  final ScanForRef scan;

  @override
  State<RedeemScreen> createState() => _RedeemScreenState();
}

class _UpperCase extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue oldValue, TextEditingValue newValue) =>
      newValue.copyWith(text: newValue.text.toUpperCase());
}

class _RedeemScreenState extends State<RedeemScreen> {
  final _text = TextEditingController();
  bool _busy = false; // a redemption is on the wire
  bool _asking = false; // the confirmation is up (blocks a second tap)
  RedeemError? _error;
  PassRedemption? _done;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  String? get _ref => normalizeRef(_text.text);

  Future<void> _scan() async {
    final ref = await widget.scan(context);
    if (ref == null || !mounted) return;
    setState(() { _text.text = ref; _error = null; });
    await _submit();
  }

  Future<void> _submit() async {
    final ref = _ref;
    if (ref == null || _busy || _asking || !widget.controller.online) return;
    // One confirmation — this uses the guest's stop and pays the venue.
    _asking = true;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(ctx.tr('redeem.confirmTitle', {'ref': ref.length > 8 ? ref.substring(0, 8) : ref})),
        content: Text(ctx.tr('redeem.confirmBody')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), style: TextButton.styleFrom(minimumSize: const Size(88, 48)), child: Text(ctx.tr('redeem.cancel'))),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), style: FilledButton.styleFrom(minimumSize: const Size(120, 48)), child: Text(ctx.tr('redeem.confirm'))),
        ],
      ),
    );
    _asking = false;
    if (ok != true || !mounted) return;
    setState(() { _busy = true; _error = null; });
    try {
      final r = await widget.source.redeem(widget.poiId, ref);
      HapticFeedback.heavyImpact();
      if (mounted) setState(() { _done = r; _busy = false; });
    } on RedeemException catch (e) {
      if (mounted) setState(() { _error = e.error; _busy = false; });
    } catch (_) {
      if (mounted) setState(() { _error = RedeemError.unknown; _busy = false; });
    } finally {
      // Realtime would bring it too; don't depend on that.
      widget.controller.refresh();
    }
  }

  void _again() => setState(() { _done = null; _error = null; _text.clear(); });

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(context.tr('redeem.title'))),
      body: SafeArea(
        child: ListenableBuilder(
          listenable: widget.controller,
          builder: (context, _) => _done != null ? _success(context, _done!) : _form(context),
        ),
      ),
    );
  }

  Widget _form(BuildContext context) {
    final online = widget.controller.online;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(context.tr('redeem.intro'), style: rtText(context, size: 16, color: RT.mutedForeground, height: 1.4)),
        const SizedBox(height: 20),
        TextField(
          controller: _text,
          autofocus: true,
          autocorrect: false,
          enableSuggestions: false,
          textCapitalization: TextCapitalization.characters,
          textInputAction: TextInputAction.go,
          inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9a-fA-F\-\s]')), LengthLimitingTextInputFormatter(40), _UpperCase()],
          onChanged: (_) => setState(() => _error = null),
          onSubmitted: (_) => _submit(),
          textAlign: TextAlign.center,
          style: rtText(context, family: RTFont.mono, size: 30, weight: FontWeight.w700, letterSpacing: 4, latinOnly: true),
          // The hint must never look like a value that is already typed in.
          decoration: InputDecoration(
            labelText: context.tr('redeem.field'),
            hintText: context.tr('redeem.hint'),
            hintStyle: rtText(context, size: 16, color: RT.mutedForeground.withValues(alpha: 0.7)),
            border: const OutlineInputBorder(),
          ),
        ),
        if (!online) ...[
          const SizedBox(height: 12),
          Text(context.tr('redeem.offline'), style: rtText(context, size: 15, color: const Color(0xFFFBBF24))),
        ],
        if (_error != null) ...[
          const SizedBox(height: 12),
          Semantics(
            liveRegion: true,
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: RT.destructive.withValues(alpha: 0.18), borderRadius: BorderRadius.circular(12), border: Border.all(color: RT.destructive)),
              child: Text(context.tr('redeem.errors.${_error!.name}'), style: rtText(context, size: 16, height: 1.35)),
            ),
          ),
        ],
        const SizedBox(height: 20),
        FilledButton(
          onPressed: _ref != null && online && !_busy ? _submit : null,
          style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)),
          child: _busy
              ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5))
              : Text(context.tr('redeem.submit')),
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: online && !_busy ? _scan : null,
          icon: const Icon(Icons.qr_code_scanner),
          label: Text(context.tr('redeem.scan')),
          style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(56), foregroundColor: RT.foreground),
        ),
      ],
    );
  }

  Widget _success(BuildContext context, PassRedemption r) {
    final lang = I18nScope.of(context).lang;
    final stop = widget.controller.data?.stopById(r.stopId);
    return ListView(
      padding: const EdgeInsets.all(24),
      children: [
        const SizedBox(height: 16),
        const Icon(Icons.check_circle, color: Color(0xFF34D399), size: 88),
        const SizedBox(height: 16),
        Text(context.tr('redeem.doneTitle'), textAlign: TextAlign.center, style: rtText(context, size: 16, color: RT.mutedForeground)),
        const SizedBox(height: 8),
        Text(stop?.menu(lang) ?? context.tr('today.redeemed'), textAlign: TextAlign.center, style: rtText(context, family: RTFont.display, size: 28, weight: FontWeight.w700, height: 1.25)),
        const SizedBox(height: 8),
        Text('${formatBangkokTime(r.redeemedAt)} · ${formatBaht(r.merchantBudgetSatang)}', textAlign: TextAlign.center, style: rtText(context, family: RTFont.mono, size: 18)),
        const SizedBox(height: 32),
        FilledButton(onPressed: () => Navigator.of(context).pop(), style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(56)), child: Text(context.tr('redeem.done'))),
        const SizedBox(height: 8),
        TextButton(onPressed: _again, style: TextButton.styleFrom(minimumSize: const Size.fromHeight(48)), child: Text(context.tr('redeem.another'))),
      ],
    );
  }
}
