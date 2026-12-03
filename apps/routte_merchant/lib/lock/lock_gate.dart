import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import '../alerts/prefs.dart';
import '../services.dart';

/// Biometric unlock: when turned on in Settings, the app asks for Face ID /
/// passcode on launch and after being away longer than [grace]. The child stays
/// mounted underneath, so Today keeps listening while locked — only hidden.
class LockGate extends StatefulWidget {
  const LockGate({super.key, required this.child, required this.onSignOut, this.grace = const Duration(seconds: 60), this.now});
  final Widget child;
  final Future<void> Function() onSignOut;
  final Duration grace;
  final DateTime Function()? now;

  @override
  State<LockGate> createState() => _LockGateState();
}

class _LockGateState extends State<LockGate> with WidgetsBindingObserver {
  bool _checked = false;
  bool _locked = false;
  bool _asking = false;
  DateTime? _leftAt;

  DateTime _now() => (widget.now ?? DateTime.now)();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _start();
  }

  Future<void> _start() async {
    final on = await DevicePrefs.getBool(DevicePrefs.lockKey, false);
    if (!mounted) return;
    setState(() { _checked = true; _locked = on; });
    if (on) _unlock();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // `inactive` also fires for the Face ID sheet itself; only real backgrounding counts.
    if (state == AppLifecycleState.paused || state == AppLifecycleState.hidden) {
      _leftAt ??= _now();
    } else if (state == AppLifecycleState.resumed) {
      final left = _leftAt;
      _leftAt = null;
      if (left != null && _now().difference(left) >= widget.grace) _relock();
    }
  }

  Future<void> _relock() async {
    if (!await DevicePrefs.getBool(DevicePrefs.lockKey, false) || !mounted) return;
    setState(() => _locked = true);
    _unlock();
  }

  Future<void> _unlock() async {
    if (_asking || !mounted) return;
    _asking = true;
    final auth = ServicesScope.of(context).auth;
    final reason = context.tr('lock.reason');
    final ok = await auth.authenticate(reason);
    _asking = false;
    if (ok && mounted) setState(() => _locked = false);
  }

  @override
  Widget build(BuildContext context) {
    if (!_checked) return const Scaffold(body: SizedBox.shrink());
    return Stack(
      children: [
        // Not just covered: hidden from taps and screen readers too.
        ExcludeSemantics(excluding: _locked, child: IgnorePointer(ignoring: _locked, child: widget.child)),
        if (_locked)
          Positioned.fill(
            child: Scaffold(
              body: SafeArea(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 32),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(Icons.lock_outline, size: 56, color: RT.accent),
                      const SizedBox(height: 16),
                      Text(context.tr('lock.title'), textAlign: TextAlign.center, style: rtText(context, family: RTFont.display, size: 22, weight: FontWeight.w700)),
                      const SizedBox(height: 24),
                      FilledButton(onPressed: _unlock, style: FilledButton.styleFrom(minimumSize: const Size(220, 56)), child: Text(context.tr('lock.unlock'))),
                      const SizedBox(height: 8),
                      TextButton(
                        onPressed: () async {
                          await widget.onSignOut();
                          if (mounted) setState(() => _locked = false);
                        },
                        style: TextButton.styleFrom(minimumSize: const Size(220, 48)),
                        child: Text(context.tr('lock.signOut')),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
