/// Build-time switches. All off by default.
class Features {
  Features._();

  /// AI routes (and the Walk Mode that hangs off them), Explore, Passport and
  /// Pro. Cut from the Phuket pilot (decided 3 Dec 2026) so the app is the Route
  /// Pass only; the code stays. `--dart-define=AI_PRODUCT=true` shows the entry
  /// points again (Explore and Passport still have no tab — see AppShell).
  static const aiProduct = bool.fromEnvironment('AI_PRODUCT');
}
