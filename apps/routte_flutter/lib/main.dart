import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import 'auth/auth_gate.dart';
import 'core/links.dart';
import 'core/strings.dart';
import 'route/route_store.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await RoutteSupabase.init();
  await RouteStore.I.load();
  final i18n = await loadStrings();
  runApp(RoutteApp(i18n: i18n));
  unawaited(LinkHandler.start());
}

class RoutteApp extends StatelessWidget {
  const RoutteApp({super.key, required this.i18n});
  final I18n i18n;

  @override
  Widget build(BuildContext context) {
    return I18nScope(
      i18n: i18n,
      child: ListenableBuilder(
        listenable: i18n,
        builder: (context, _) => MaterialApp(
          title: 'Routte',
          debugShowCheckedModeBanner: false,
          theme: buildTheme(),
          locale: i18n.locale,
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          supportedLocales: const [Locale('th'), Locale('en')],
          navigatorKey: navigatorKey,
          home: const AuthGate(),
        ),
      ),
    );
  }
}
