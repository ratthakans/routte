import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/analytics.dart';
import '../core/share.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';
import 'pass_api.dart';
import 'pass_ref_line.dart';
import 'support_line.dart';
import 'wallet_screen.dart' show thb;

const _fatal = {
  'not_paid',
  'expired',
  'wrong_stop',
  'already_redeemed',
  'not_found',
};
const _windowSec = 90;

enum _Stage { ask, code, confirming, done }

/// The Dynamic Redeem Screen. The guest first confirms they are with staff (a
/// code is spent the moment it is issued; six in ten minutes lock the stop),
/// then a one-time code is minted and shown with a countdown ring, a live clock
/// and drifting stripes — things only a live phone does, so a screenshot is
/// obvious. Staff watch the guest slide to confirm.
class RedeemScreen extends StatefulWidget {
  const RedeemScreen({
    super.key,
    required this.token,
    required this.stop,
    this.total = 4,
    this.shareUrl,
    this.passRef,
  });
  final String token;
  final PassStop stop;
  final int total;

  /// The route's public page (with `?ref`); no Share without it.
  final Uri? shareUrl;

  /// Shown with the code, for staff to type if redeeming by code fails.
  final String? passRef;
  @override
  State<RedeemScreen> createState() => _RedeemScreenState();
}

class _RedeemScreenState extends State<RedeemScreen>
    with TickerProviderStateMixin {
  _Stage _stage = _Stage.ask;
  RedeemCode? _code;
  bool _minting = false;
  String? _fatalCode;
  String? _notice; // non-fatal error key
  int _remainingMs = 0;
  Timer? _tick;
  late final AnimationController _drift = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 3200),
  )..repeat();

  bool get _live =>
      _code != null &&
      _remainingMs > 0 &&
      (_stage == _Stage.code || _stage == _Stage.confirming);

  @override
  void dispose() {
    _tick?.cancel();
    _drift.dispose();
    super.dispose();
  }

  Future<void> _mint() async {
    if (_minting) return;
    setState(() {
      _minting = true;
      _notice = null;
      _code = null;
      _stage = _Stage.code;
    });
    final r = await PassApi.redeemStart(widget.token, widget.stop.id);
    if (!mounted) return;
    if (r.ok) {
      Analytics.track('pass_redeem_started', {
        'stop': widget.stop.position,
      }, widget.token);
      HapticFeedback.mediumImpact();
      setState(() {
        _minting = false;
        _code = r.data;
        _remainingMs = math.max(
          0,
          r.data!.expiresAt.difference(DateTime.now()).inMilliseconds,
        );
      });
      _tick?.cancel();
      _tick = Timer.periodic(const Duration(milliseconds: 250), (_) {
        if (!mounted || _code == null) return;
        final ms = math.max(
          0,
          _code!.expiresAt.difference(DateTime.now()).inMilliseconds,
        );
        setState(() => _remainingMs = ms);
        if (ms == 0) _tick?.cancel();
      });
    } else {
      final c = r.code ?? 'unknown';
      Analytics.track('pass_redeem_failed', {
        'step': 'start',
        'code': c,
        'stop': widget.stop.position,
      }, widget.token);
      setState(() {
        _minting = false;
        if (_fatal.contains(c)) {
          _fatalCode = c;
        } else {
          _notice = c == 'network' ? 'network' : c;
        }
      });
    }
  }

  Future<void> _confirm() async {
    if (_stage != _Stage.code || _code == null) return;
    setState(() => _stage = _Stage.confirming);
    final r = await PassApi.redeemConfirm(
      widget.token,
      widget.stop.id,
      _code!.code,
    );
    if (!mounted) return;
    if (r.ok) {
      Analytics.track('pass_redeemed', {
        'stop': widget.stop.position,
      }, widget.token);
      HapticFeedback.heavyImpact();
      _tick?.cancel();
      setState(() => _stage = _Stage.done);
      return;
    }
    final c = r.code ?? 'unknown';
    Analytics.track('pass_redeem_failed', {
      'step': 'confirm',
      'code': c,
      'stop': widget.stop.position,
    }, widget.token);
    if (_fatal.contains(c)) {
      setState(() {
        _fatalCode = c;
        _stage = _Stage.code;
      });
    } else {
      // The code lapsed or the signal dropped: say so and mint a fresh one.
      setState(() {
        _notice = c;
        _stage = _Stage.code;
        _code = null;
      });
      _mint();
    }
  }

  @override
  Widget build(BuildContext context) {
    final stop = widget.stop;
    final showCode = _stage == _Stage.code || _stage == _Stage.confirming;
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 8, 24, 20),
          child: Column(
            children: [
              SizedBox(
                height: 44,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    if (_live && _fatalCode == null)
                      Row(
                        children: [
                          _Pulse(),
                          const SizedBox(width: 8),
                          Text(
                            context.tr('pass.redeem.live'),
                            style: rtText(
                              context,
                              family: RTFont.mono,
                              size: 12,
                              weight: FontWeight.w700,
                              color: RT.accent,
                              letterSpacing: 2.4,
                            ),
                          ),
                        ],
                      )
                    else
                      const SizedBox.shrink(),
                    GestureDetector(
                      onTap: () =>
                          Navigator.of(context).pop(_stage == _Stage.done),
                      child: Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: RT.surface2,
                          border: Border.all(color: RT.border),
                        ),
                        child: Icon(
                          Icons.close,
                          size: 18,
                          color: RT.foreground,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              Text(
                stop.title,
                textAlign: TextAlign.center,
                style: rtText(
                  context,
                  family: RTFont.display,
                  size: 24,
                  weight: FontWeight.w700,
                  height: 1.15,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                stop.venue,
                style: rtText(context, size: 14, color: RT.mutedForeground),
              ),
              const SizedBox(height: 14),
              Container(
                constraints: const BoxConstraints(maxWidth: 320),
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 12,
                ),
                decoration: BoxDecoration(
                  color: RT.accent.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: RT.accent.withValues(alpha: 0.4)),
                ),
                child: Column(
                  children: [
                    Text(
                      stop.menu,
                      textAlign: TextAlign.center,
                      style: rtText(
                        context,
                        size: 17,
                        weight: FontWeight.w600,
                        height: 1.3,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      thb(stop.storeValueSatang),
                      style: rtText(
                        context,
                        family: RTFont.mono,
                        size: 13,
                        color: RT.mutedForeground,
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: Center(
                  child: SingleChildScrollView(
                    child: _middle(context, showCode),
                  ),
                ),
              ),
              _bottom(context, showCode),
            ],
          ),
        ),
      ),
    );
  }

  Widget _middle(BuildContext context, bool showCode) {
    if (_fatalCode != null) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(
            Icons.warning_amber_rounded,
            size: 34,
            color: Color(0xFFFCA5A5),
          ),
          const SizedBox(height: 10),
          Text(
            context.tr('pass.err.$_fatalCode'),
            textAlign: TextAlign.center,
            style: rtText(
              context,
              size: 16,
              color: const Color(0xFFFCA5A5),
              height: 1.4,
            ),
          ),
          const SizedBox(height: 12),
          if (widget.passRef != null)
            PassRefLine(passRef: widget.passRef!, center: true),
          const SupportLine(subject: 'Route Pass redeem'),
        ],
      );
    }
    if (_stage == _Stage.ask) {
      return ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 300),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              context.tr('pass.redeem.readyTitle'),
              textAlign: TextAlign.center,
              style: rtText(
                context,
                family: RTFont.display,
                size: 21,
                weight: FontWeight.w700,
                height: 1.2,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              context.tr('pass.redeem.readyBody'),
              textAlign: TextAlign.center,
              style: rtText(
                context,
                size: 14,
                color: RT.mutedForeground,
                height: 1.5,
              ),
            ),
          ],
        ),
      );
    }
    if (_stage == _Stage.done) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 96,
            height: 96,
            decoration: BoxDecoration(
              gradient: RT.gradientAccent,
              shape: BoxShape.circle,
            ),
            child: Icon(Icons.check, size: 52, color: RT.accentForeground),
          ),
          const SizedBox(height: 20),
          Text(
            context.tr('pass.redeem.done'),
            style: rtText(
              context,
              family: RTFont.display,
              size: 26,
              weight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            context.tr('pass.redeem.doneBody', {'menu': widget.stop.menu}),
            textAlign: TextAlign.center,
            style: rtText(context, size: 16, color: RT.mutedForeground),
          ),
        ],
      );
    }
    // code stage
    final expired = _code != null && _remainingMs == 0;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (_code != null && !expired)
          _CodeRing(code: _code!.code, remainingMs: _remainingMs, drift: _drift)
        else if (_minting)
          SizedBox(
            width: 296,
            height: 296,
            child: Center(child: CircularProgressIndicator(color: RT.accent)),
          )
        else
          SizedBox(
            width: 296,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  expired
                      ? context.tr('pass.redeem.expired')
                      : context.tr('pass.redeem.failedStart'),
                  textAlign: TextAlign.center,
                  style: rtText(
                    context,
                    size: 16,
                    color: const Color(0xFFFCA5A5),
                  ),
                ),
                const SizedBox(height: 14),
                PrimaryButton(
                  label: context.tr('pass.redeem.getNew'),
                  expand: false,
                  height: 48,
                  onTap: _mint,
                ),
              ],
            ),
          ),
        if (_notice != null && !_minting)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Text(
              context.tr('pass.err.$_notice'),
              textAlign: TextAlign.center,
              style: rtText(context, size: 13, color: const Color(0xFFFCA5A5)),
            ),
          ),
        if (_notice != null && !_minting)
          const SupportLine(subject: 'Route Pass redeem'),
        if (widget.passRef != null)
          PassRefLine(passRef: widget.passRef!, center: true),
        if (_live)
          Padding(
            padding: const EdgeInsets.only(top: 16),
            child: Container(
              width: 296,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: RT.card,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: RT.border),
              ),
              child: Text(
                I18nScope.of(context).lang == 'th'
                    ? 'ดูผู้เยี่ยมชมเลื่อนปุ่มยืนยันต่อหน้าคุณ แล้วเสิร์ฟ: ${widget.stop.menu}'
                    : 'Watch the guest slide to confirm, then serve: ${widget.stop.menu}',
                textAlign: TextAlign.center,
                style: rtText(
                  context,
                  size: 13,
                  weight: FontWeight.w600,
                  height: 1.4,
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _bottom(BuildContext context, bool showCode) {
    if (_stage == _Stage.done && widget.shareUrl != null) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Builder(
            builder: (b) => SoftButton(
              label: context.tr('share.cta'),
              icon: Icons.ios_share,
              onTap: () {
                HapticFeedback.selectionClick();
                Sharer.text(
                  b,
                  '${context.tr('share.stop', {'n': widget.stop.position, 'total': widget.total})} ${widget.shareUrl}',
                );
              },
            ),
          ),
          const SizedBox(height: 12),
          PrimaryButton(
            label: context.tr('pass.redeem.continue'),
            height: 56,
            onTap: () => Navigator.of(context).pop(true),
          ),
        ],
      );
    }
    if (_fatalCode != null || _stage == _Stage.done) {
      return PrimaryButton(
        label: context.tr('pass.redeem.continue'),
        height: 56,
        onTap: () =>
            Navigator.of(context)
                .pop(_stage == _Stage.done || _fatalCode == 'already_redeemed'),
      );
    }
    if (_stage == _Stage.ask) {
      return Column(
        children: [
          PrimaryButton(
            label: context.tr('pass.redeem.readyYes'),
            height: 56,
            onTap: _mint,
          ),
          const SizedBox(height: 12),
          SoftButton(
            label: context.tr('pass.redeem.readyNo'),
            onTap: () => Navigator.of(context).pop(false),
          ),
        ],
      );
    }
    if (_live) {
      return Column(
        children: [
          _SlideToConfirm(
            label: context.tr('pass.redeem.slide'),
            disabled: _stage == _Stage.confirming,
            onConfirm: _confirm,
          ),
          const SizedBox(height: 10),
          Text(
            context.tr('pass.redeem.slideHint'),
            textAlign: TextAlign.center,
            style: rtText(context, size: 13, color: RT.mutedForeground),
          ),
        ],
      );
    }
    return const SizedBox(height: 56);
  }
}

class _Pulse extends StatefulWidget {
  @override
  State<_Pulse> createState() => _PulseState();
}

class _PulseState extends State<_Pulse> with SingleTickerProviderStateMixin {
  late final c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1000),
  )..repeat(reverse: true);
  @override
  void dispose() {
    c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => FadeTransition(
    opacity: Tween(begin: 0.35, end: 1.0).animate(c),
    child: Container(
      width: 8,
      height: 8,
      decoration: BoxDecoration(color: RT.accent, shape: BoxShape.circle),
    ),
  );
}

/// The code in a ring that drains over the window; drifting stripes and a
/// clock ticking to the hundredth sit behind/under the digits.
class _CodeRing extends StatelessWidget {
  const _CodeRing({
    required this.code,
    required this.remainingMs,
    required this.drift,
  });
  final String code;
  final int remainingMs;
  final Animation<double> drift;

  @override
  Widget build(BuildContext context) {
    final frac = (remainingMs / (_windowSec * 1000)).clamp(0.0, 1.0);
    return Semantics(
      label: '${context.tr('pass.redeem.oneTime')} $code',
      child: SizedBox(
        width: 296,
        height: 296,
        child: Stack(
          alignment: Alignment.center,
          children: [
            CustomPaint(
              size: const Size(296, 296),
              painter: _RingPainter(frac),
            ),
            ClipOval(
              child: Container(
                width: 252,
                height: 252,
                color: const Color(0xFFFFFAF5),
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    AnimatedBuilder(
                      animation: drift,
                      builder: (_, _) => CustomPaint(
                        size: const Size(252, 252),
                        painter: _StripePainter(drift.value),
                      ),
                    ),
                    Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          code,
                          style: const TextStyle(
                            fontFamily: RTFont.mono,
                            fontWeight: FontWeight.w700,
                            fontSize: 40,
                            letterSpacing: 4,
                            color: Color(0xFF171717),
                            height: 1,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                        const SizedBox(height: 10),
                        const _LiveClock(),
                        const SizedBox(height: 4),
                        Text(
                          context.tr('pass.redeem.expiresIn', {
                            's': (remainingMs / 1000).ceil(),
                          }),
                          style: const TextStyle(
                            fontFamily: RTFont.mono,
                            fontSize: 11,
                            color: Color(0xFF525252),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.frac);
  final double frac;
  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final r = size.width / 2 - 8;
    final track = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8
      ..color = RT.border;
    canvas.drawCircle(c, r, track);
    final arc = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8
      ..strokeCap = StrokeCap.round
      ..color = frac < 0.2 ? const Color(0xFFF87171) : RT.accent;
    canvas.drawArc(
      Rect.fromCircle(center: c, radius: r),
      -math.pi / 2,
      2 * math.pi * frac,
      false,
      arc,
    );
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.frac != frac;
}

class _StripePainter extends CustomPainter {
  _StripePainter(this.t);
  final double t;
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()..color = const Color(0xFFF97316).withValues(alpha: 0.16);
    const period = 88.27;
    canvas.save();
    canvas.translate(t * period, 0);
    for (double x = -period * 3; x < size.width + period; x += period) {
      final path = Path()
        ..moveTo(x, 0)
        ..lineTo(x + 18, 0)
        ..lineTo(x + 18 - size.height * 0.466, size.height)
        ..lineTo(x - size.height * 0.466, size.height)
        ..close();
      canvas.drawPath(path, p);
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_StripePainter old) => old.t != t;
}

class _LiveClock extends StatefulWidget {
  const _LiveClock();
  @override
  State<_LiveClock> createState() => _LiveClockState();
}

class _LiveClockState extends State<_LiveClock>
    with SingleTickerProviderStateMixin {
  late final _ticker = createTicker((_) => setState(() {}))..start();
  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  String _p(int n, [int w = 2]) => n.toString().padLeft(w, '0');
  @override
  Widget build(BuildContext context) {
    final n = DateTime.now();
    return Text.rich(
      TextSpan(
        children: [
          TextSpan(text: '${_p(n.hour)}:${_p(n.minute)}:${_p(n.second)}'),
          TextSpan(
            text: '.${_p(n.millisecond ~/ 10)}',
            style: const TextStyle(color: Color(0xFFEA580C)),
          ),
        ],
      ),
      style: const TextStyle(
        fontFamily: RTFont.mono,
        fontSize: 12,
        color: Color(0xFF525252),
        fontFeatures: [FontFeature.tabularFigures()],
      ),
    );
  }
}

/// Slide to confirm: the knob must reach the end (≥92%).
class _SlideToConfirm extends StatefulWidget {
  const _SlideToConfirm({
    required this.label,
    required this.disabled,
    required this.onConfirm,
  });
  final String label;
  final bool disabled;
  final VoidCallback onConfirm;
  @override
  State<_SlideToConfirm> createState() => _SlideToConfirmState();
}

class _SlideToConfirmState extends State<_SlideToConfirm> {
  double _x = 0;
  static const _knob = 56.0;

  @override
  void didUpdateWidget(_SlideToConfirm old) {
    super.didUpdateWidget(old);
    if (widget.disabled && !old.disabled) {
      /* keep position while confirming */
    }
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, c) {
        final max = math.max(0.0, c.maxWidth - _knob - 8);
        return Semantics(
          button: true,
          label: widget.label,
          onTap: widget.disabled ? null : widget.onConfirm,
          child: Opacity(
            opacity: widget.disabled ? 0.5 : 1,
            child: Container(
              height: 64,
              decoration: BoxDecoration(
                color: RT.accent.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(32),
                border: Border.all(color: RT.accent.withValues(alpha: 0.4)),
              ),
              child: Stack(
                children: [
                  Positioned(
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: _x + _knob + 4,
                    child: Container(
                      decoration: BoxDecoration(
                        gradient: RT.gradientAccent.withOpacity(0.3),
                        borderRadius: BorderRadius.circular(32),
                      ),
                    ),
                  ),
                  Center(
                    child: Padding(
                      padding: const EdgeInsets.only(left: 40),
                      child: Text(
                        widget.label,
                        style: rtText(
                          context,
                          size: 14,
                          weight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    left: 4 + _x,
                    top: 4,
                    child: GestureDetector(
                      onHorizontalDragUpdate: widget.disabled
                          ? null
                          : (d) => setState(
                              () => _x = (_x + d.delta.dx).clamp(0.0, max),
                            ),
                      onHorizontalDragEnd: widget.disabled
                          ? null
                          : (_) {
                              if (_x >= max * 0.92) {
                                setState(() => _x = max);
                                widget.onConfirm();
                              } else {
                                setState(() => _x = 0);
                              }
                            },
                      child: Container(
                        width: _knob,
                        height: _knob,
                        decoration: BoxDecoration(
                          gradient: RT.gradientAccent,
                          shape: BoxShape.circle,
                          boxShadow: const [
                            BoxShadow(
                              color: Colors.black38,
                              blurRadius: 8,
                              offset: Offset(0, 3),
                            ),
                          ],
                        ),
                        child: Icon(
                          Icons.keyboard_double_arrow_right,
                          size: 26,
                          color: RT.accentForeground,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
