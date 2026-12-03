import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';

/// The pass's short reference (`order.ref`). Staff type it to redeem by hand
/// when the on-screen code will not go through. Tap to copy.
class PassRefLine extends StatefulWidget {
  const PassRefLine({super.key, required this.passRef, this.center = false});
  final String passRef;
  final bool center;

  @override
  State<PassRefLine> createState() => _PassRefLineState();
}

class _PassRefLineState extends State<PassRefLine> {
  bool _copied = false;

  Future<void> _copy() async {
    await Clipboard.setData(ClipboardData(text: widget.passRef));
    HapticFeedback.selectionClick();
    if (mounted) setState(() => _copied = true);
  }

  @override
  Widget build(BuildContext context) {
    final label = context.tr(
      _copied ? 'pass.wallet.refCopied' : 'pass.wallet.ref',
      {'ref': widget.passRef},
    );
    return Semantics(
      button: true,
      label: label,
      excludeSemantics: true,
      child: GestureDetector(
        onTap: _copy,
        behavior: HitTestBehavior.opaque,
        child: SizedBox(
          height: 44,
          child: Row(
            mainAxisAlignment: widget.center
                ? MainAxisAlignment.center
                : MainAxisAlignment.start,
            children: [
              Flexible(
                child: Text(
                  label,
                  style: rtText(
                    context,
                    size: 13,
                    weight: FontWeight.w700,
                    color: RT.foreground,
                  ),
                ),
              ),
              const SizedBox(width: 6),
              Icon(
                _copied ? Icons.check : Icons.copy_outlined,
                size: 14,
                color: RT.mutedForeground,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
