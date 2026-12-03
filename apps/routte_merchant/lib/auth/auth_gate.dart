import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/connectivity.dart';
import '../money/money_source.dart';
import '../today/pass_source.dart';
import '../today/today_cache.dart';
import '../venue/venue_gate.dart';
import '../venue/venue_repository.dart';
import 'sign_in_screen.dart';

/// Signed out → sign-in; signed in → the venue gate.
class AuthGate extends StatelessWidget {
  const AuthGate({super.key, required this.client, required this.cache, required this.monitor});
  final SupabaseClient client;
  final TodayCache cache;
  final OnlineMonitor monitor;

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<AuthState>(
      stream: client.auth.onAuthStateChange,
      initialData: AuthState(AuthChangeEvent.initialSession, client.auth.currentSession),
      builder: (context, snap) {
        final session = snap.data?.session ?? client.auth.currentSession;
        if (session == null) {
          return SignInScreen(
            onSignIn: (e, p) => client.auth.signInWithPassword(email: e, password: p),
            onReset: (e) => client.auth.resetPasswordForEmail(e),
          );
        }
        return VenueGate(
          key: ValueKey(session.user.id),
          venues: SupabaseVenueRepository(client),
          source: SupabasePassSource(client),
          money: SupabaseMoneySource(client),
          cache: cache,
          monitor: monitor,
          onSignOut: () => client.auth.signOut(),
          onDeleteAccount: () async {
            await client.rpc('delete_account');
            try {
              await client.auth.signOut();
            } catch (_) {
              await client.auth.signOut(scope: SignOutScope.local);
            }
          },
        );
      },
    );
  }
}
