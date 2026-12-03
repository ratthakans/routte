import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import 'pass_api.dart';

/// The Route Recap Card — a 1080×1920 PNG (IG Story), drawn to the same layout
/// as the web's src/lib/passRecap.ts: the Vibe name and a stamp per stop,
/// hollow for the ones not redeemed yet.
class RecapLabels {
  const RecapLabels({
    required this.vibe,
    required this.tagline,
    required this.stamp,
    required this.dateLine,
    required this.site,
  });
  final String vibe, tagline, stamp, dateLine, site;
}

const _w = 1080.0, _h = 1920.0;
const _accent = Color(0xFFF97316), _glow = Color(0xFFFB923C);
const _bg = Color(0xFF0B0E14), _fg = Color(0xFFF1F3F5);
const _muted = Color(0x9EF1F3F5);

Future<Uint8List> renderRecap(PassWallet wallet, RecapLabels labels) async {
  final rec = ui.PictureRecorder();
  final c = Canvas(rec, const Rect.fromLTWH(0, 0, _w, _h));
  const all = Rect.fromLTWH(0, 0, _w, _h);

  c.drawRect(all, Paint()..color = _bg);
  c.drawRect(
    all,
    Paint()
      ..shader = ui.Gradient.radial(const Offset(_w * 0.8, 260), 900, [
        _accent.withValues(alpha: 0.38),
        _accent.withValues(alpha: 0),
      ]),
  );
  final grid = Paint()
    ..color = const Color(0x0BFFFFFF)
    ..strokeWidth = 2;
  for (var x = -_h; x < _w; x += 90) {
    c.drawLine(Offset(x, _h), Offset(x + _h, 0), grid);
  }

  TextPainter tp(
    String s,
    double size, {
    FontWeight weight = FontWeight.w400,
    Color color = _fg,
    String family = RTFont.display,
    int lines = 1,
    double max = _w - 180,
    TextAlign align = TextAlign.left,
    double height = 1.15,
  }) => TextPainter(
    text: TextSpan(
      text: s,
      style: TextStyle(
        fontFamily: family,
        fontFamilyFallback: const [RTFont.thai],
        fontSize: size,
        fontWeight: weight,
        color: color,
        height: height,
      ),
    ),
    textDirection: TextDirection.ltr,
    textAlign: align,
    maxLines: lines,
    ellipsis: '…',
  )..layout(minWidth: align == TextAlign.center ? max : 0, maxWidth: max);

  double draw(TextPainter p, double x, double y) {
    p.paint(c, Offset(x, y));
    return y + p.height;
  }

  draw(tp('ROUTTE', 44, weight: FontWeight.w500, family: RTFont.logo), 90, 104);
  var y = draw(
    tp(
      '${wallet.city.toUpperCase()} · ${wallet.area.toUpperCase()}',
      30,
      weight: FontWeight.w600,
      color: _accent,
      family: RTFont.mono,
    ),
    90,
    218,
  );
  y = draw(
    tp(labels.vibe, 112, weight: FontWeight.w700, lines: 3, height: 1.12),
    90,
    y + 56,
  );
  y = draw(tp(labels.tagline, 42, color: _muted, lines: 2), 90, y + 16);

  final stops = wallet.stops.take(4).toList();
  final top = math.min(y + 80, 900.0);
  const r = 124.0, cell = 450.0;
  for (var i = 0; i < stops.length; i++) {
    final s = stops[i];
    final cx = 90 + cell / 2 + (i % 2) * cell;
    final cy = top + r + (i ~/ 2) * 400;
    final done = s.redeemedAt != null;
    c.save();
    c.translate(cx, cy);
    c.rotate(((i.isOdd ? 1 : -1) * 6 + i * 2) * math.pi / 180);
    if (done) {
      c.drawCircle(
        Offset.zero,
        r,
        Paint()
          ..shader = ui.Gradient.linear(
            const Offset(-r, -r),
            const Offset(r, r),
            [_accent, _glow],
          ),
      );
      final dot = Paint()..color = _bg.withValues(alpha: 0.55);
      for (var k = 0; k < 48; k++) {
        final a = k / 48 * 2 * math.pi;
        c.drawCircle(Offset(math.cos(a), math.sin(a)) * (r - 20), 2.4, dot);
      }
      c.drawPath(
        Path()
          ..moveTo(-52, 4)
          ..lineTo(-14, 44)
          ..lineTo(56, -40),
        Paint()
          ..color = _bg
          ..style = PaintingStyle.stroke
          ..strokeWidth = 16
          ..strokeCap = StrokeCap.round
          ..strokeJoin = StrokeJoin.round,
      );
    } else {
      final ring = Paint()
        ..color = const Color(0x47FFFFFF)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 5;
      for (var k = 0; k < 28; k++) {
        c.drawArc(
          Rect.fromCircle(center: Offset.zero, radius: r),
          k / 28 * 2 * math.pi,
          math.pi / 28,
          false,
          ring,
        );
      }
      final n = tp(
        '${s.position}',
        90,
        weight: FontWeight.w700,
        color: _muted,
        align: TextAlign.center,
        max: 2 * r,
      );
      n.paint(c, Offset(-r, -n.height / 2));
    }
    c.restore();
    final x = cx - (cell - 30) / 2;
    final ny = draw(
      tp(
        '${s.position.toString().padLeft(2, '0')} · ${s.timeSlot}',
        26,
        weight: FontWeight.w600,
        color: done ? _accent : _muted,
        family: RTFont.mono,
        align: TextAlign.center,
        max: cell - 30,
      ),
      x,
      cy + r + 24,
    );
    draw(
      tp(
        s.venue.isEmpty ? s.title : s.venue,
        34,
        weight: FontWeight.w600,
        color: done ? _fg : _muted,
        lines: 2,
        align: TextAlign.center,
        max: cell - 30,
      ),
      x,
      ny + 8,
    );
  }

  final done = stops.where((s) => s.redeemedAt != null).length;
  draw(
    tp('$done/${stops.length} ${labels.stamp}', 64, weight: FontWeight.w700),
    90,
    _h - 280,
  );
  draw(
    tp(labels.dateLine, 34, color: _muted, family: RTFont.mono),
    90,
    _h - 190,
  );
  draw(
    tp(
      labels.site,
      36,
      weight: FontWeight.w600,
      color: _accent,
      family: RTFont.mono,
    ),
    90,
    _h - 130,
  );

  final img = await rec.endRecording().toImage(_w.toInt(), _h.toInt());
  final data = await img.toByteData(format: ui.ImageByteFormat.png);
  img.dispose();
  return data!.buffer.asUint8List();
}
