import 'package:supabase_flutter/supabase_flutter.dart';

import 'config.dart';

/// One place the Supabase client is started, so every Routte app does it the same way.
class RoutteSupabase {
  RoutteSupabase._();

  /// No-op without a key (tests, previews); callers check [Config.hasSupabase].
  static Future<void> init() async {
    if (!Config.hasSupabase) return;
    await Supabase.initialize(
      url: Config.supabaseUrl,
      publishableKey: Config.supabaseKey,
    );
  }

  static SupabaseClient get client => Supabase.instance.client;
}
