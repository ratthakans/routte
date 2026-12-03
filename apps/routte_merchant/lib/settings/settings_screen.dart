import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import '../venue/venue_repository.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({
    super.key,
    required this.venue,
    required this.venues,
    required this.onPickVenue,
    required this.onSignOut,
    required this.onDeleteAccount,
  });

  final Venue venue;
  final List<Venue> venues;
  final ValueChanged<Venue> onPickVenue;
  final Future<void> Function() onSignOut;
  final Future<void> Function() onDeleteAccount;

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  bool _deleting = false;

  Future<void> _delete() async {
    // App Store 5.1.1(v): an account made in the app can be deleted in the app.
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(ctx.tr('settings.deleteTitle')),
        content: Text(ctx.tr('settings.deleteBody')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(ctx.tr('settings.cancel'))),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: TextButton.styleFrom(foregroundColor: RT.destructive),
            child: Text(ctx.tr('settings.deleteConfirm')),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _deleting = true);
    try {
      await widget.onDeleteAccount();
      if (mounted) Navigator.of(context).popUntil((r) => r.isFirst);
    } catch (_) {
      if (!mounted) return;
      setState(() => _deleting = false);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(context.tr('settings.deleteFailed'))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final i18n = I18nScope.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(context.tr('settings.title'))),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          _Label(context.tr('settings.venue')),
          for (final v in widget.venues)
            ListTile(
              minTileHeight: 56,
              contentPadding: EdgeInsets.zero,
              title: Text(v.name),
              subtitle: v.city == null ? null : Text(v.city!),
              trailing: v.id == widget.venue.id ? Icon(Icons.check_circle, color: RT.accent) : null,
              onTap: widget.venues.length > 1 && v.id != widget.venue.id
                  ? () { widget.onPickVenue(v); Navigator.of(context).pop(); }
                  : null,
            ),
          const SizedBox(height: 16),
          _Label(context.tr('settings.language')),
          SegmentedButton<String>(
            segments: [
              ButtonSegment(value: 'th', label: Text(context.tr('shared.th'))),
              ButtonSegment(value: 'en', label: Text(context.tr('shared.en'))),
            ],
            selected: {i18n.lang},
            onSelectionChanged: (s) => i18n.setLang(s.first),
            style: const ButtonStyle(minimumSize: WidgetStatePropertyAll(Size(0, 48))),
          ),
          const SizedBox(height: 32),
          OutlinedButton.icon(
            onPressed: _deleting ? null : () async { await widget.onSignOut(); if (context.mounted) Navigator.of(context).popUntil((r) => r.isFirst); },
            icon: const Icon(Icons.logout),
            label: Text(context.tr('settings.signOut')),
            style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(52), foregroundColor: RT.destructive),
          ),
          const SizedBox(height: 8),
          TextButton(
            onPressed: _deleting ? null : _delete,
            style: TextButton.styleFrom(minimumSize: const Size.fromHeight(48), foregroundColor: RT.mutedForeground),
            child: Text(_deleting ? context.tr('settings.deleting') : context.tr('settings.deleteAccount')),
          ),
        ],
      ),
    );
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Text(text.toUpperCase(), style: rtText(context, family: RTFont.mono, size: 12, weight: FontWeight.w700, color: RT.mutedForeground, letterSpacing: 2)),
  );
}
