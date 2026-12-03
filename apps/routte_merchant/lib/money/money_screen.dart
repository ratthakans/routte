import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

/// F3 builds the bi-weekly statement here. F1 ships the tab so the shape is final.
class MoneyScreen extends StatelessWidget {
  const MoneyScreen({super.key, required this.venueName, this.onOpenSettings});
  final String venueName;
  final VoidCallback? onOpenSettings;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text(context.tr('money.title'), style: rtText(context, family: RTFont.display, size: 24, weight: FontWeight.w700))),
                  if (onOpenSettings != null)
                    IconButton(tooltip: context.tr('settings.title'), onPressed: onOpenSettings, icon: const Icon(Icons.settings_outlined), iconSize: 24, constraints: const BoxConstraints(minWidth: 48, minHeight: 48)),
                ],
              ),
              const SizedBox(height: 24),
              Text(context.tr('money.soon'), style: rtText(context, size: 16, color: RT.mutedForeground)),
            ],
          ),
        ),
      ),
    );
  }
}
