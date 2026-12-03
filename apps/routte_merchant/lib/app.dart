import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import 'alerts/push.dart';
import 'alerts/sound.dart';
import 'auth/auth_gate.dart';
import 'core/connectivity.dart';
import 'lock/authenticator.dart';
import 'lock/lock_gate.dart';
import 'money/demo_money.dart';
import 'owner/owner_backend.dart';
import 'services.dart';
import 'shell/app_shell.dart';
import 'today/demo_source.dart';
import 'today/today_cache.dart';
import 'venue/venue_repository.dart';

/// `--dart-define=DEMO_MODE=true` shows sample data without a backend. Honoured
/// only outside release builds: a venue must never be shown made-up passes.
const _demoFlag = bool.fromEnvironment('DEMO_MODE');
bool get demoMode => _demoFlag && !kReleaseMode;

class MerchantApp extends StatefulWidget {
  const MerchantApp({super.key, required this.i18n});
  final I18n i18n;

  @override
  State<MerchantApp> createState() => _MerchantAppState();
}

class _MerchantAppState extends State<MerchantApp> {
  late final Services _services = _buildServices();
  I18n get i18n => widget.i18n;

  Services _buildServices() {
    final push = NativePushChannel();
    return Services(
      sound: AssetArrivalSound(),
      push: push,
      auth: LocalAuthenticator(),
      owner: demoMode ? DemoOwnerBackend() : Config.hasSupabase ? SupabaseOwnerBackend(RoutteSupabase.client) : const UnsupportedOwnerBackend(),
      registrar: !demoMode && Config.hasSupabase ? PushRegistrar(push, SupabasePushBackend(RoutteSupabase.client)) : null,
    );
  }

  @override
  Widget build(BuildContext context) {
    return ServicesScope(
      services: _services,
      child: I18nScope(
      i18n: i18n,
      child: ListenableBuilder(
        listenable: i18n,
        builder: (context, _) => MaterialApp(
          title: 'Routte Merchant',
          debugShowCheckedModeBanner: false,
          theme: buildTheme(),
          locale: i18n.locale,
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          supportedLocales: const [Locale('th'), Locale('en')],
          home: _home(),
        ),
      ),
      ),
    );
  }

  Widget _home() {
    final cache = PrefsTodayCache();
    final monitor = ConnectivityOnlineMonitor();
    if (demoMode) {
      return LockGate(onSignOut: () async {}, child: AppShell(
        venue: const Venue(id: 'demo', name: 'Routte Review Café', city: 'Phuket'),
        venues: const [Venue(id: 'demo', name: 'Routte Review Café', city: 'Phuket')],
        onPickVenue: (_) {},
        source: DemoPassSource(),
        money: DemoMoneySource(),
        cache: MemoryTodayCache(),
        monitor: monitor,
        onSignOut: () async {},
        onDeleteAccount: () async {},
      ));
    }
    if (!Config.hasSupabase) return const _NoConfig();
    return AuthGate(client: RoutteSupabase.client, cache: cache, monitor: monitor);
  }
}

class _NoConfig extends StatelessWidget {
  const _NoConfig();
  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Text(context.tr('auth.noConfig'), textAlign: TextAlign.center, style: rtText(context, size: 16)),
      ),
    ),
  );
}
