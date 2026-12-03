import 'package:material_ui/material_ui.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:routte_core/routte_core.dart';

import 'pass_ref.dart';

/// Default [ScanForRef]: a full-screen camera that returns the first QR that is
/// a pass ref. Anything else is named as such and ignored.
Future<String?> openScanner(BuildContext context) =>
    Navigator.of(context).push<String>(MaterialPageRoute<String>(builder: (_) => const ScanScreen()));

class ScanScreen extends StatefulWidget {
  const ScanScreen({super.key});
  @override
  State<ScanScreen> createState() => _ScanScreenState();
}

class _ScanScreenState extends State<ScanScreen> {
  final _controller = MobileScannerController(formats: const [BarcodeFormat.qrCode]);
  bool _done = false;
  bool _wrong = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _onDetect(BarcodeCapture capture) {
    if (_done) return;
    for (final b in capture.barcodes) {
      final raw = b.rawValue;
      if (raw == null) continue;
      final ref = refFromScan(raw);
      if (ref != null) {
        _done = true;
        Navigator.of(context).pop(ref);
        return;
      }
      if (!_wrong && mounted) setState(() => _wrong = true);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(context.tr('redeem.scanTitle'))),
      body: Stack(
        fit: StackFit.expand,
        children: [
          MobileScanner(
            controller: _controller,
            onDetect: _onDetect,
            errorBuilder: (context, error) => Center(
              child: Padding(
                padding: const EdgeInsets.all(32),
                child: Text(context.tr('redeem.scanNoCamera'), textAlign: TextAlign.center, style: rtText(context, size: 16)),
              ),
            ),
          ),
          if (_wrong)
            Positioned(
              left: 24,
              right: 24,
              bottom: 48,
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(color: const Color(0xCC000000), borderRadius: BorderRadius.circular(12)),
                child: Text(context.tr('redeem.scanWrong'), textAlign: TextAlign.center, style: rtText(context, size: 16)),
              ),
            ),
        ],
      ),
    );
  }
}
