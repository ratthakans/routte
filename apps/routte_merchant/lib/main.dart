import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import 'app.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await RoutteSupabase.init();
  final i18n = await I18n.load(sources: const [I18n.coreSource, 'assets/i18n/{lang}.json']);
  runApp(MerchantApp(i18n: i18n));
}
