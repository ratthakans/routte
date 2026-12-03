/// Build-time config. The publishable key is public by design but is not
/// committed; pass it with `--dart-define-from-file=env.json` (see README).
class Config {
  Config._();
  static const supabaseUrl = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: 'https://hykhcatdsydtdhtgwrrb.supabase.co',
  );
  static const supabaseKey = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');
  static bool get hasSupabase => supabaseKey.isNotEmpty;
}
