import 'dart:typed_data';

import 'package:share_plus/share_plus.dart';
import 'package:material_ui/material_ui.dart';

/// The system share sheet. Returns true only when something was actually sent.
class Sharer {
  Sharer._();

  static Rect _origin(BuildContext c) {
    final box = c.findRenderObject() as RenderBox?;
    return box == null || !box.hasSize
        ? const Rect.fromLTWH(0, 0, 1, 1)
        : box.localToGlobal(Offset.zero) & box.size;
  }

  static Future<bool> text(BuildContext context, String text) async {
    final r = await SharePlus.instance.share(
      ShareParams(text: text, sharePositionOrigin: _origin(context)),
    );
    return r.status == ShareResultStatus.success;
  }

  static Future<bool> png(
    BuildContext context,
    Uint8List bytes, {
    required String filename,
    required String text,
  }) async {
    final r = await SharePlus.instance.share(
      ShareParams(
        files: [XFile.fromData(bytes, mimeType: 'image/png')],
        fileNameOverrides: [filename],
        text: text,
        sharePositionOrigin: _origin(context),
      ),
    );
    return r.status == ShareResultStatus.success;
  }
}
