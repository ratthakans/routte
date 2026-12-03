import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

/// Email + password, with autofill hints so Keychain / 1Password offer to fill,
/// a show-password toggle, and forgot-password. Errors are shown in the staff
/// member's language, never the server's English.
class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key, required this.onSignIn, required this.onReset});
  final Future<void> Function(String email, String password) onSignIn;
  final Future<void> Function(String email) onReset;

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _show = false;
  bool _busy = false;
  String? _error;
  String? _notice;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  String _msg(Object e) {
    final s = '$e'.toLowerCase();
    if (s.contains('invalid login') || s.contains('invalid_credentials')) return context.tr('auth.wrong');
    if (s.contains('socket') || s.contains('network') || s.contains('failed host') || s.contains('timeout')) return context.tr('auth.network');
    return context.tr('auth.generic');
  }

  Future<void> _submit() async {
    if (_busy) return;
    setState(() { _busy = true; _error = null; _notice = null; });
    try {
      await widget.onSignIn(_email.text.trim(), _password.text);
    } catch (e) {
      if (mounted) setState(() => _error = _msg(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _reset() async {
    final email = _email.text.trim();
    if (email.isEmpty) return;
    setState(() { _busy = true; _error = null; _notice = null; });
    try {
      await widget.onReset(email);
      // Same message whether or not the address has an account.
      if (mounted) setState(() => _notice = context.tr('auth.resetSent'));
    } catch (e) {
      if (mounted) setState(() => _error = _msg(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 380),
              child: AutofillGroup(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text('ROUTTE', textAlign: TextAlign.center, style: rtText(context, family: RTFont.logo, size: 22, letterSpacing: 6, latinOnly: true)),
                    const SizedBox(height: 4),
                    Text(context.tr('app.name'), textAlign: TextAlign.center, style: rtText(context, size: 14, color: RT.mutedForeground)),
                    const SizedBox(height: 32),
                    TextField(
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      textInputAction: TextInputAction.next,
                      autofillHints: const [AutofillHints.username, AutofillHints.email],
                      autocorrect: false,
                      enableSuggestions: false,
                      textCapitalization: TextCapitalization.none,
                      style: rtText(context, size: 16),
                      decoration: InputDecoration(labelText: context.tr('auth.email')),
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _password,
                      obscureText: !_show,
                      textInputAction: TextInputAction.go,
                      autofillHints: const [AutofillHints.password],
                      autocorrect: false,
                      enableSuggestions: false,
                      onSubmitted: (_) => _submit(),
                      style: rtText(context, size: 16),
                      decoration: InputDecoration(
                        labelText: context.tr('auth.password'),
                        suffixIcon: IconButton(
                          tooltip: _show ? context.tr('auth.hidePassword') : context.tr('auth.showPassword'),
                          onPressed: () => setState(() => _show = !_show),
                          icon: Icon(_show ? Icons.visibility_off : Icons.visibility),
                          constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                        ),
                      ),
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Text(_error!, style: rtText(context, size: 14, color: RT.destructive)),
                    ],
                    if (_notice != null) ...[
                      const SizedBox(height: 12),
                      Text(_notice!, style: rtText(context, size: 14, color: const Color(0xFF34D399))),
                    ],
                    const SizedBox(height: 20),
                    FilledButton(
                      onPressed: _busy ? null : _submit,
                      style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(52)),
                      child: _busy
                          ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                          : Text(context.tr('auth.signIn')),
                    ),
                    const SizedBox(height: 4),
                    TextButton(
                      onPressed: _busy ? null : _reset,
                      style: TextButton.styleFrom(minimumSize: const Size.fromHeight(48)),
                      child: Text(context.tr('auth.forgot')),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
