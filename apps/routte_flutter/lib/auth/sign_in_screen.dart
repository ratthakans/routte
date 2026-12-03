import 'package:material_ui/material_ui.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../home/account_sheet.dart' show LegalLinks;
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';

/// Where the system browser sends the member back after Google/Apple. The
/// React 1.0 app already uses `routte://home`, so Supabase Auth's allowed
/// redirect URLs already contain it.
const authRedirect = 'routte://home';

/// Email + password, and Google / Apple through the browser flow — the same
/// methods as src/pages/Auth.tsx. (Native Sign in with Apple comes later and
/// needs the capability enabled on the developer account.)
class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});
  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _signup = false;
  bool _busy = false;
  bool _show = false;
  String? _error;
  String? _confirmSentTo;

  static final _emailRe = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

  SupabaseClient get _sb => Supabase.instance.client;

  Future<void> _submit() async {
    final email = _email.text.trim();
    if (!_emailRe.hasMatch(email)) {
      setState(() => _error = context.tr('auth.invalidEmail'));
      return;
    }
    if (_password.text.length < 6) {
      setState(() => _error = context.tr('auth.passwordTooShort'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (_signup) {
        final r = await _sb.auth.signUp(
          email: email,
          password: _password.text,
          emailRedirectTo: authRedirect,
        );
        if (r.session == null && mounted) {
          setState(() => _confirmSentTo = email);
        }
      } else {
        await _sb.auth.signInWithPassword(
          email: email,
          password: _password.text,
        );
      }
    } on AuthException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) setState(() => _error = context.tr('auth.authFailed'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _forgot() async {
    final email = _email.text.trim();
    if (!_emailRe.hasMatch(email)) {
      setState(() => _error = context.tr('auth.enterEmailFirst'));
      return;
    }
    try {
      await _sb.auth.resetPasswordForEmail(
        email,
        redirectTo: 'routte://auth/recovery',
      );
      if (mounted) setState(() => _error = context.tr('auth.resetSent'));
    } catch (_) {
      if (mounted) setState(() => _error = context.tr('auth.resetFailed'));
    }
  }

  Future<void> _oauth(OAuthProvider p, String failedKey) async {
    try {
      await _sb.auth.signInWithOAuth(
        p,
        redirectTo: authRedirect,
        authScreenLaunchMode: LaunchMode.externalApplication,
      );
    } catch (_) {
      if (mounted) setState(() => _error = context.tr(failedKey));
    }
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final i18n = I18nScope.of(context);
    final th = i18n.lang == 'th';
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(24, 16, 24, 32),
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  'ROUTTE',
                  style: rtText(
                    context,
                    family: RTFont.logo,
                    size: 18,
                    weight: FontWeight.w500,
                    letterSpacing: 1.1,
                    latinOnly: true,
                  ),
                ),
                _LangPill(i18n: i18n),
              ],
            ),
            const SizedBox(height: 40),
            Text(
              context.tr('auth.headline1'),
              style: rtText(
                context,
                family: RTFont.display,
                size: th ? 34 : 38,
                weight: FontWeight.w700,
                height: 1.05,
              ),
            ),
            Text(
              context.tr('auth.headline2'),
              style: rtText(
                context,
                family: RTFont.serif,
                size: th ? 34 : 40,
                weight: th ? FontWeight.w700 : FontWeight.w400,
                style: FontStyle.italic,
                color: th ? RT.accent : RT.foreground,
                height: 1.05,
              ),
            ),
            const SizedBox(height: 12),
            Text(
              context.tr('auth.tagline'),
              style: rtText(
                context,
                size: 14,
                color: RT.mutedForeground,
                height: 1.5,
              ),
            ),
            const SizedBox(height: 28),
            if (_confirmSentTo != null)
              ..._confirm(context)
            else
              ..._form(context),
          ],
        ),
      ),
    );
  }

  List<Widget> _confirm(BuildContext context) => [
    Text(
      context.tr('auth.checkEmailTitle'),
      style: rtText(
        context,
        family: RTFont.display,
        size: 22,
        weight: FontWeight.w700,
      ),
    ),
    const SizedBox(height: 8),
    Text(
      context.tr('auth.checkEmailBody', {'email': _confirmSentTo}),
      style: rtText(context, size: 14, color: RT.mutedForeground, height: 1.5),
    ),
    const SizedBox(height: 20),
    SoftButton(
      label: context.tr('auth.backToSignIn'),
      onTap: () => setState(() {
        _confirmSentTo = null;
        _signup = false;
      }),
    ),
  ];

  List<Widget> _form(BuildContext context) => [
    SoftButton(
      label: context.tr('auth.continueGoogle'),
      onTap: () => _oauth(OAuthProvider.google, 'auth.googleFailed'),
      icon: Icons.language,
    ),
    const SizedBox(height: 10),
    SoftButton(
      label: context.tr('auth.continueApple'),
      onTap: () => _oauth(OAuthProvider.apple, 'auth.appleFailed'),
      icon: Icons.apple,
    ),
    const SizedBox(height: 18),
    Row(
      children: [
        Expanded(child: Container(height: 1, color: RT.border)),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Text(
            context.tr('auth.or'),
            style: rtText(context, size: 12, color: RT.mutedForeground),
          ),
        ),
        Expanded(child: Container(height: 1, color: RT.border)),
      ],
    ),
    const SizedBox(height: 18),
    _Field(
      controller: _email,
      hint: context.tr('auth.email'),
      keyboard: TextInputType.emailAddress,
      autofill: AutofillHints.email,
    ),
    const SizedBox(height: 10),
    _Field(
      controller: _password,
      hint: context.tr('auth.password'),
      obscure: !_show,
      autofill: _signup ? AutofillHints.newPassword : AutofillHints.password,
      suffix: GestureDetector(
        onTap: () => setState(() => _show = !_show),
        child: SizedBox(
          width: 44,
          height: 44,
          child: Icon(
            _show ? Icons.visibility_off : Icons.visibility,
            size: 18,
            color: RT.mutedForeground,
          ),
        ),
      ),
    ),
    if (!_signup)
      Align(
        alignment: Alignment.centerRight,
        child: GestureDetector(
          onTap: _forgot,
          child: Container(
            height: 44,
            alignment: Alignment.center,
            child: Text(
              context.tr('auth.forgot'),
              style: rtText(
                context,
                size: 13,
                weight: FontWeight.w600,
                color: RT.accent,
              ),
            ),
          ),
        ),
      ),
    if (_error != null)
      Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: Text(
          _error!,
          style: rtText(context, size: 13, color: const Color(0xFFFCA5A5)),
        ),
      ),
    PrimaryButton(
      label: context.tr(_signup ? 'auth.createAccount' : 'auth.signIn'),
      onTap: _submit,
      busy: _busy,
    ),
    GestureDetector(
      onTap: () => setState(() {
        _signup = !_signup;
        _error = null;
      }),
      child: Container(
        height: 52,
        alignment: Alignment.center,
        child: Text(
          context.tr(_signup ? 'auth.haveAccount' : 'auth.noAccount'),
          style: rtText(
            context,
            size: 13,
            weight: FontWeight.w600,
            color: RT.mutedForeground,
          ),
        ),
      ),
    ),
    Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Text(
        context.tr('auth.terms'),
        textAlign: TextAlign.center,
        style: rtText(context, size: 12, color: RT.mutedForeground),
      ),
    ),
    const Center(child: LegalLinks()),
  ];
}

class _Field extends StatelessWidget {
  const _Field({
    required this.controller,
    required this.hint,
    this.obscure = false,
    this.keyboard,
    this.suffix,
    this.autofill,
  });
  final TextEditingController controller;
  final String hint;
  final bool obscure;
  final TextInputType? keyboard;
  final Widget? suffix;
  final String? autofill;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 52,
      padding: const EdgeInsets.only(left: 16, right: 4),
      decoration: BoxDecoration(
        color: RT.surface2,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: RT.border),
      ),
      child: Row(
        children: [
          Expanded(
            child: TextField(
              controller: controller,
              obscureText: obscure,
              keyboardType: keyboard,
              autocorrect: false,
              autofillHints: [?autofill],
              cursorColor: RT.accent,
              style: rtText(context, size: 15),
              decoration: InputDecoration(
                border: InputBorder.none,
                hintText: hint,
                hintStyle: rtText(context, size: 15, color: RT.mutedForeground),
              ),
            ),
          ),
          ?suffix,
        ],
      ),
    );
  }
}

class _LangPill extends StatelessWidget {
  const _LangPill({required this.i18n});
  final I18n i18n;
  @override
  Widget build(BuildContext context) {
    Widget seg(String code, String label) {
      final on = i18n.lang == code;
      return GestureDetector(
        onTap: () => i18n.setLang(code),
        behavior: HitTestBehavior.opaque,
        child: Container(
          constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
          alignment: Alignment.center,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            decoration: BoxDecoration(
              gradient: on ? RT.gradientAccent : null,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Text(
              label,
              style: rtText(
                context,
                size: 12,
                weight: FontWeight.w700,
                color: on ? RT.accentForeground : RT.foreground,
              ),
            ),
          ),
        ),
      );
    }

    return Container(
      decoration: BoxDecoration(
        color: RT.surface2,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: RT.border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [seg('th', 'ไทย'), seg('en', 'EN')],
      ),
    );
  }
}
