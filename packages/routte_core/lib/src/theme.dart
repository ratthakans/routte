import 'package:material_ui/material_ui.dart';

import 'tokens.dart';

/// Font families bundled in this package (every Anuphan weight 100–700, so Thai
/// bold is really bold and not a fallback to light). Package fonts are addressed
/// as `packages/routte_core/<Family>`.
class RTFont {
  RTFont._();
  static const _p = 'packages/routte_core/';
  static const body = '${_p}Inter';
  static const display = '${_p}SpaceGrotesk';
  static const logo = '${_p}Unbounded';
  static const mono = '${_p}IBMPlexMono';
  static const serif = '${_p}InstrumentSerif';
  static const thai = '${_p}Anuphan';
}

/// Builds a text style for the active language.
///
/// Thai: Anuphan first for every family (the Latin faces have no Thai glyphs,
/// and a per-glyph fallback picks a different weight), and **no letter-spacing
/// at all** — Thai vowels and tone marks sit on their consonant, tracking pulls
/// each cluster apart. Same rule as `:lang(th)` in src/index.css.
TextStyle rtText(
  BuildContext context, {
  String family = RTFont.body,
  double size = 14,
  FontWeight weight = FontWeight.w400,
  Color? color,
  double? height,
  double letterSpacing = 0,
  FontStyle? style, // ignored in Thai (Anuphan has no italic)
  bool latinOnly = false, // the wordmark stays Unbounded in Thai too
}) {
  final th = !latinOnly && Localizations.localeOf(context).languageCode == 'th';
  return TextStyle(
    fontFamily: th ? RTFont.thai : family,
    fontFamilyFallback: const [RTFont.thai, RTFont.body],
    fontSize: size,
    fontWeight: weight,
    fontStyle: th ? FontStyle.normal : style,
    color: color ?? RT.foreground,
    height: height,
    letterSpacing: th ? 0 : letterSpacing,
  );
}

ThemeData buildTheme() {
  final scheme = ColorScheme.dark(
    surface: RT.background,
    onSurface: RT.foreground,
    primary: RT.accent,
    onPrimary: RT.accentForeground,
    secondary: RT.accent,
    onSecondary: RT.accentForeground,
    error: RT.destructive,
    outline: RT.border,
  );
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    colorScheme: scheme,
    scaffoldBackgroundColor: RT.background,
    canvasColor: RT.background,
    fontFamily: RTFont.body,
    fontFamilyFallback: const [RTFont.thai],
  );
}
