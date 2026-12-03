import 'package:routte_core/routte_core.dart';

/// Where the member app's strings come from; later files win. `{lang}.json`
/// are the React app's own (tool/sync_i18n.sh), `overlay_*` are Flutter-only.
Future<I18n> loadStrings() => I18n.load(
  sources: const [
    I18n.coreSource,
    'assets/i18n/{lang}.json',
    'assets/i18n/overlay_{lang}.json',
  ],
);
