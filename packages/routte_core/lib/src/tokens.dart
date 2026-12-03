import 'package:material_ui/material_ui.dart';

/// Design tokens from the v1.0 dark theme (src/index.css :root). Same HSL
/// values as the web app so the two stay one brand.
Color _hsl(double h, double s, double l, [double a = 1]) =>
    HSLColor.fromAHSL(a, h, s / 100, l / 100).toColor();

class RT {
  RT._();
  static final background = _hsl(222, 30, 4);
  static final foreground = _hsl(210, 15, 96);
  static final card = _hsl(222, 24, 8);
  static final surface1 = _hsl(222, 24, 7);
  static final surface2 = _hsl(222, 22, 10);
  static final surface3 = _hsl(222, 20, 13);
  static final muted = _hsl(222, 20, 12);
  static final mutedForeground = _hsl(218, 10, 58);
  static final border = _hsl(222, 18, 14);
  static final borderStrong = _hsl(222, 18, 22);
  static final accent = _hsl(24, 95, 56);
  static final accentGlow = _hsl(24, 100, 66);
  static final accentForeground = _hsl(24, 45, 11);
  static final coralLight = _hsl(24, 40, 14);
  static final destructive = _hsl(0, 70, 45);
  static final activity = _hsl(165, 70, 48);

  /// bg-gradient-accent: 135deg accent → accent-glow.
  static final gradientAccent = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [accent, accentGlow],
  );

  /// glow-accent (shadow-glow).
  static final glowAccent = [
    BoxShadow(
      color: accent.withValues(alpha: 0.45),
      blurRadius: 40,
      offset: const Offset(0, 12),
      spreadRadius: -10,
    ),
    BoxShadow(
      color: accent.withValues(alpha: 0.25),
      blurRadius: 12,
      offset: const Offset(0, 4),
      spreadRadius: -4,
    ),
  ];

  static const radius = 14.0; // --radius 0.875rem
}
