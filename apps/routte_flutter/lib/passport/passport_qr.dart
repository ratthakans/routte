import 'dart:async';
import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import 'passport_api.dart';

/// The member's dynamic passport QR: a single-use code minted on the server,
/// refreshed as its 60 s window lapses, so a screenshot is worthless the moment
/// it is used or expires. Staff scan it in the Merchant app.
Future<void> showPassportQr(BuildContext context) {
  return showGeneralDialog<void>(
    context: context,
    barrierDismissible: true,
    barrierLabel: context.tr('common.close'),
    barrierColor: RT.background.withValues(alpha: 0.88),
    transitionDuration: const Duration(milliseconds: 220),
    pageBuilder: (_, _, _) => const _PassportQr(),
    transitionBuilder: (_, a, _, c) => BackdropFilter(
      filter: ImageFilter.blur(sigmaX: 12 * a.value, sigmaY: 12 * a.value),
      child: FadeTransition(
        opacity: a,
        child: ScaleTransition(
          scale: Tween(begin: 0.94, end: 1.0).animate(a),
          child: c,
        ),
      ),
    ),
  );
}

class _PassportQr extends StatefulWidget {
  const _PassportQr();
  @override
  State<_PassportQr> createState() => _PassportQrState();
}

class _PassportQrState extends State<_PassportQr> {
  static const _window = 60;
  String? _token, _error;
  DateTime? _expires;
  int _remaining = _window;
  bool _loading = false, _cooling = false;
  int _failures = 0;
  Timer? _tick, _cool;
  String _name = '';
  bool _pro = false;

  @override
  void initState() {
    super.initState();
    _mint();
    _tick = Timer.periodic(const Duration(milliseconds: 250), (_) {
      final e = _expires;
      if (e == null || !mounted) return;
      final secs = math.max(
        0,
        (e.difference(DateTime.now()).inMilliseconds / 1000).round(),
      );
      if (secs != _remaining) setState(() => _remaining = secs);
      if (secs <= 0 && !_loading && _error == null) _mint();
    });
    _who();
  }

  @override
  void dispose() {
    _tick?.cancel();
    _cool?.cancel();
    super.dispose();
  }

  Future<void> _who() async {
    final u = Supabase.instance.client.auth.currentUser;
    if (u == null) return;
    try {
      final p = await Supabase.instance.client
          .from('profiles')
          .select('display_name')
          .eq('user_id', u.id)
          .maybeSingle();
      final t = await getTier(u.id);
      if (!mounted) return;
      setState(() {
        _name = chosenName(p?['display_name'] as String?, u.email) ?? '';
        _pro = t.pro;
      });
    } catch (_) {}
  }

  Future<void> _mint() async {
    if (_loading) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    final r = await issueToken();
    if (!mounted) return;
    if (r is TokenResult) {
      _failures = 0;
      HapticFeedback.lightImpact();
      final ttl = r.expiresAt.difference(DateTime.now()).inMilliseconds;
      setState(() {
        _loading = false;
        _token = r.token;
        // Measured on this device's clock, so a phone running ahead does not
        // see every fresh code as already expired.
        _expires = DateTime.now().add(
          Duration(
            milliseconds: ttl > 5000 && ttl <= _window * 1000
                ? ttl
                : _window * 1000,
          ),
        );
        _remaining = _window;
      });
      return;
    }
    // A failed mint stops the auto-refresh; retry is held back 2 s, 4 s, 8 s…
    // (a rate limit waits at least 10 s).
    _failures++;
    final code = r as String;
    final backoff = math.min(30000, 2000 * math.pow(2, _failures - 1).toInt());
    final wait = code == 'rate_limited' ? math.max(10000, backoff) : backoff;
    _cooling = true;
    _cool?.cancel();
    _cool = Timer(Duration(milliseconds: wait), () {
      if (mounted) setState(() => _cooling = false);
    });
    setState(() {
      _loading = false;
      _token = null;
      _expires = null;
      _error = code == 'rate_limited'
          ? 'shared.redeem.rateLimited'
          : code == 'unauthenticated'
          ? 'shared.redeem.signInAgain'
          : 'shared.redeem.failed';
    });
  }

  @override
  Widget build(BuildContext context) {
    final th = I18nScope.of(context).lang == 'th';
    final progress = (_remaining / _window).clamp(0.0, 1.0);
    return Material(
      color: Colors.transparent,
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 360),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Align(
                  alignment: Alignment.centerRight,
                  child: Semantics(
                    button: true,
                    label: context.tr('common.close'),
                    excludeSemantics: true,
                    child: GestureDetector(
                      onTap: () => Navigator.of(context).pop(),
                      behavior: HitTestBehavior.opaque,
                      child: SizedBox(
                        width: 44,
                        height: 44,
                        child: Center(
                          child: Container(
                            width: 36,
                            height: 36,
                            decoration: BoxDecoration(
                              color: RT.surface2.withValues(alpha: 0.8),
                              shape: BoxShape.circle,
                              border: Border.all(color: RT.border),
                            ),
                            child: const Icon(Icons.close, size: 18),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
                Text(
                  th
                      ? context.tr('passportQr.title')
                      : context.tr('passportQr.title').toUpperCase(),
                  style: rtText(
                    context,
                    family: RTFont.mono,
                    size: 10,
                    color: RT.accent,
                    letterSpacing: 2.8,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '${_pro ? '🟠' : '🟢'} ${_name.isEmpty ? context.tr('passportQr.member') : _name}',
                  textAlign: TextAlign.center,
                  style: rtText(
                    context,
                    family: RTFont.display,
                    size: 18,
                    weight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 22),
                SizedBox(
                  width: 304,
                  height: 304,
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      CustomPaint(
                        size: const Size(304, 304),
                        painter: _RingPainter(progress),
                      ),
                      Container(
                        width: 228,
                        height: 228,
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(18),
                        ),
                        alignment: Alignment.center,
                        child: _token != null && _error == null
                            ? QrImageView(
                                data: 'routte:redeem:$_token',
                                size: 204,
                                padding: EdgeInsets.zero,
                                backgroundColor: Colors.white,
                                errorCorrectionLevel: QrErrorCorrectLevel.M,
                              )
                            : _error != null
                            ? Padding(
                                padding: const EdgeInsets.all(18),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Text(
                                      context.tr(_error!),
                                      textAlign: TextAlign.center,
                                      style: rtText(
                                        context,
                                        size: 12,
                                        color: const Color(0xFF525252),
                                        height: 1.4,
                                      ),
                                    ),
                                    const SizedBox(height: 10),
                                    GestureDetector(
                                      onTap: (_loading || _cooling)
                                          ? null
                                          : _mint,
                                      child: Opacity(
                                        opacity: (_loading || _cooling)
                                            ? 0.5
                                            : 1,
                                        child: Container(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 14,
                                            vertical: 8,
                                          ),
                                          decoration: BoxDecoration(
                                            color: RT.accent,
                                            borderRadius: BorderRadius.circular(
                                              99,
                                            ),
                                          ),
                                          child: Text(
                                            context.tr('shared.redeem.retry'),
                                            style: rtText(
                                              context,
                                              size: 12,
                                              weight: FontWeight.w700,
                                              color: RT.accentForeground,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              )
                            : const SizedBox(
                                width: 24,
                                height: 24,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Color(0xFFA3A3A3),
                                ),
                              ),
                      ),
                    ],
                  ),
                ),
                if (_token != null && _error == null)
                  Padding(
                    padding: const EdgeInsets.only(top: 20),
                    child: Text.rich(
                      TextSpan(
                        children: [
                          TextSpan(
                            text: '${context.tr('passportQr.refreshesIn')} ',
                          ),
                          TextSpan(
                            text: context.tr('shared.redeem.secondsShort', {
                              'n': _remaining,
                            }),
                            style: TextStyle(
                              color: RT.accent,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ],
                      ),
                      style: rtText(
                        context,
                        family: RTFont.mono,
                        size: 11,
                        color: RT.mutedForeground,
                      ),
                    ),
                  ),
                const SizedBox(height: 14),
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 270),
                  child: Text(
                    context.tr('passportQr.instruction'),
                    textAlign: TextAlign.center,
                    style: rtText(
                      context,
                      size: 14,
                      height: 1.5,
                      color: RT.mutedForeground,
                    ),
                  ),
                ),
                const SizedBox(height: 18),
                // For the person behind the counter: Thai first, deliberately
                // not translated — every venue is in Thailand.
                Container(
                  constraints: const BoxConstraints(maxWidth: 300),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 12,
                  ),
                  decoration: BoxDecoration(
                    color: RT.accent.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: RT.accent.withValues(alpha: 0.3)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'สำหรับพนักงาน · FOR STAFF',
                        style: rtText(
                          context,
                          family: RTFont.mono,
                          size: 10,
                          color: RT.accent,
                          letterSpacing: 2,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'สแกนรหัสนี้ในแอป Routte Merchant เพื่อใช้สิทธิ์ลูกค้า',
                        style: rtText(
                          context,
                          size: 13,
                          weight: FontWeight.w600,
                          height: 1.4,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Scan this in the Routte Merchant app to apply the member’s perk.',
                        style: rtText(
                          context,
                          size: 11,
                          height: 1.4,
                          color: RT.mutedForeground,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.progress);
  final double progress;
  @override
  void paint(Canvas canvas, Size s) {
    final c = s.center(Offset.zero);
    final r = 136.0;
    canvas.drawCircle(
      c,
      r,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 6
        ..color = RT.border,
    );
    canvas.drawArc(
      Rect.fromCircle(center: c, radius: r),
      -math.pi / 2,
      2 * math.pi * progress,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 6
        ..strokeCap = StrokeCap.round
        ..color = RT.accent,
    );
  }

  @override
  bool shouldRepaint(_RingPainter o) => o.progress != progress;
}
