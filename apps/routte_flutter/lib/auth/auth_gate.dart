import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/config.dart';
import '../home/home_screen.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import 'sign_in_screen.dart';

/// Signed in → Home. Signed out → sign-in. (A pass wallet opens without either:
/// it is reached by its link and needs no account.)
class AuthGate extends StatelessWidget {
  const AuthGate({super.key});

  @override
  Widget build(BuildContext context) {
    if (!Config.hasSupabase) {
      return Scaffold(
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: Text(
              'Missing SUPABASE_PUBLISHABLE_KEY.\nRun with --dart-define-from-file=env.json',
              textAlign: TextAlign.center,
              style: rtText(
                context,
                family: RTFont.mono,
                size: 12,
                color: RT.mutedForeground,
              ),
            ),
          ),
        ),
      );
    }
    // Debug-only: look at Home without an account (--dart-define=DEV_SKIP_AUTH=true).
    if (kDebugMode && const bool.fromEnvironment('DEV_SKIP_AUTH')) {
      return const HomeScreen();
    }
    final auth = Supabase.instance.client.auth;
    return StreamBuilder<AuthState>(
      stream: auth.onAuthStateChange,
      initialData: AuthState(
        AuthChangeEvent.initialSession,
        auth.currentSession,
      ),
      builder: (context, snap) => snap.data?.session == null
          ? const SignInScreen()
          : const HomeScreen(),
    );
  }
}
