import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:routte_core/routte_core.dart';

import '../core/analytics.dart';
import '../core/share.dart';
import '../widgets/common.dart';
import 'pass_api.dart';
import 'pass_ref_line.dart';
import 'support_line.dart';
import 'wallet_screen.dart' show fmtDate, thb;

const _fatal = {
  'not_paid',
  'expired',
  'wrong_stop',
  'already_redeemed',
  'not_found',
};

/// No clear answer: the stop may or may not have been used.
const _unsure = {'network', 'server_error', 'unknown'};

enum _Stage { ask, slide, sending, done }

/// Redeeming a stop. The guest says they are with staff, slides in front of
/// them, and on the server's `ok` the whole screen becomes the proof: a clock
/// running to the hundredth, the time since redeeming, moving stripes, the
/// venue, the stop and the set menu — things a screenshot can't fake.
class RedeemScreen extends StatefulWidget {
  const RedeemScreen({
    super.key,
    required this.token,
    required this.stop,
    this.total = 4,
    this.shareUrl,
    this.passRef,
    this.redeem,
    this.reload,
  });
  final String token;
  final PassStop stop;
  final int total;

  /// The route's public page (with `?ref`); no Share without it.
  final Uri? shareUrl;

  /// Shown for staff to note if redeeming on this screen fails.
  final String? passRef;

  /// Stand-ins for [PassApi.redeem] and [PassApi.wallet] in tests.
  final Future<PassResult<DateTime>> Function()? redeem;
  final Future<PassResult<PassWallet>> Function()? reload;

  @override
  State<RedeemScreen> createState() => _RedeemScreenState();
}

class _RedeemScreenState extends State<RedeemScreen> {
  _Stage _stage = _Stage.ask;
  String? _fatalCode;
  String? _notice; // non-fatal error code
  int _attempt = 0; // a new slider for every try
  DateTime? _unansweredSince;
  DateTime? _redeemedAt; // the server's time
  DateTime? _shownSince; // this phone's clock, for "n s ago"

  void _withStaff() {
    Analytics.track('pass_redeem_started', {
      'stop': widget.stop.position,
    }, widget.token);
    HapticFeedback.mediumImpact();
    setState(() => _stage = _Stage.slide);
  }

  Future<void> _redeem() async {
    if (_stage != _Stage.slide) return;
    final sentAt = DateTime.now();
    setState(() {
      _stage = _Stage.sending;
      _notice = null;
    });
    final r =
        await (widget.redeem?.call() ??
            PassApi.redeem(widget.token, widget.stop.id));
    if (!mounted) return;
    if (r.ok) return _succeed(r.data!, DateTime.now());
    var c = r.code ?? 'unknown';
    // An earlier slide got no answer but did reach the server: the wallet says
    // when, and staff still need to see the proof.
    if (c == 'already_redeemed' && _unansweredSince != null) {
      final at = await _recordedSince(_unansweredSince!);
      if (!mounted) return;
      if (at != null) return _succeed(at, at);
    }
    Analytics.track('pass_redeem_failed', {
      'step': 'redeem',
      'code': c,
      'stop': widget.stop.position,
    }, widget.token);
    if (_unsure.contains(c)) _unansweredSince ??= sentAt;
    setState(() {
      _stage = _Stage.slide;
      _attempt++;
      if (_fatal.contains(c)) {
        _fatalCode = c;
      } else {
        _notice = c;
      }
    });
  }

  /// When this stop was redeemed, if the live wallet shows it happened around
  /// or after [since] (five minutes of slack for a phone clock that is off).
  Future<DateTime?> _recordedSince(DateTime since) async {
    final r =
        await (widget.reload?.call() ??
            PassApi.wallet(widget.token, I18nScope.of(context).lang));
    final w = r.data;
    if (w == null || w.cached) return null;
    for (final s in w.stops) {
      final at = s.id == widget.stop.id ? s.redeemedAt : null;
      if (at != null &&
          at.isAfter(since.subtract(const Duration(minutes: 5)))) {
        return at;
      }
    }
    return null;
  }

  void _succeed(DateTime at, DateTime shownSince) {
    Analytics.track('pass_redeemed', {
      'stop': widget.stop.position,
    }, widget.token);
    HapticFeedback.heavyImpact();
    Future<void>.delayed(
      const Duration(milliseconds: 180),
      HapticFeedback.heavyImpact,
    );
    setState(() {
      _redeemedAt = at;
      _shownSince = shownSince;
      _stage = _Stage.done;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_stage == _Stage.done) {
      return _Proof(
        stop: widget.stop,
        total: widget.total,
        passRef: widget.passRef,
        shareUrl: widget.shareUrl,
        redeemedAt: _redeemedAt!,
        shownSince: _shownSince!,
      );
    }
    final stop = widget.stop;
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 8, 24, 20),
          child: Column(
            children: [
              SizedBox(
                height: 44,
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    _CloseButton(
                      background: RT.surface2,
                      color: RT.foreground,
                      onTap: () => Navigator.of(context).pop(false),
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
                  child: SingleChildScrollView(child: _middle(context)),
                ),
              ),
              _bottom(context),
            ],
          ),
        ),
      ),
    );
  }

  Widget _middle(BuildContext context) {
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
    final ask = _stage == _Stage.ask;
    return ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 300),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            context.tr(
              ask ? 'pass.redeem.readyTitle' : 'pass.redeem.slideTitle',
            ),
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
            context.tr(ask ? 'pass.redeem.readyBody' : 'pass.redeem.slideBody'),
            textAlign: TextAlign.center,
            style: rtText(
              context,
              size: 14,
              color: RT.mutedForeground,
              height: 1.5,
            ),
          ),
          if (_notice != null) ...[
            const SizedBox(height: 16),
            Text(
              context.tr(
                _unsure.contains(_notice)
                    ? 'pass.redeem.unsure'
                    : 'pass.err.$_notice',
              ),
              textAlign: TextAlign.center,
              style: rtText(
                context,
                size: 13,
                color: const Color(0xFFFCA5A5),
                height: 1.4,
              ),
            ),
            if (widget.passRef != null)
              PassRefLine(passRef: widget.passRef!, center: true),
            const SupportLine(subject: 'Route Pass redeem'),
          ],
        ],
      ),
    );
  }

  Widget _bottom(BuildContext context) {
    if (_fatalCode != null) {
      return PrimaryButton(
        label: context.tr('pass.redeem.continue'),
        height: 56,
        onTap: () =>
            Navigator.of(context).pop(_fatalCode == 'already_redeemed'),
      );
    }
    if (_stage == _Stage.ask) {
      return Column(
        children: [
          PrimaryButton(
            label: context.tr('pass.redeem.readyYes'),
            height: 56,
            onTap: _withStaff,
          ),
          const SizedBox(height: 12),
          SoftButton(
            label: context.tr('pass.redeem.readyNo'),
            onTap: () => Navigator.of(context).pop(false),
          ),
        ],
      );
    }
    final sending = _stage == _Stage.sending;
    return Column(
      children: [
        _SlideToConfirm(
          key: ValueKey(_attempt),
          label: context.tr(
            sending ? 'pass.redeem.sending' : 'pass.redeem.slide',
          ),
          disabled: sending,
          onConfirm: _redeem,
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
}

class _CloseButton extends StatelessWidget {
  const _CloseButton({
    required this.background,
    required this.color,
    required this.onTap,
  });
  final Color background, color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: context.tr('pass.common.close'),
    child: GestureDetector(
      onTap: onTap,
      child: Container(
        width: 44,
        height: 44,
        decoration: BoxDecoration(shape: BoxShape.circle, color: background),
        child: Icon(Icons.close, size: 18, color: color),
      ),
    ),
  );
}

/// The full-screen success staff look at. Everything on it keeps moving.
class _Proof extends StatefulWidget {
  const _Proof({
    required this.stop,
    required this.total,
    required this.passRef,
    required this.shareUrl,
    required this.redeemedAt,
    required this.shownSince,
  });
  final PassStop stop;
  final int total;
  final String? passRef;
  final Uri? shareUrl;
  final DateTime redeemedAt, shownSince;

  @override
  State<_Proof> createState() => _ProofState();
}

class _ProofState extends State<_Proof> with SingleTickerProviderStateMixin {
  late final AnimationController _drift = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2400),
  )..repeat();

  @override
  void dispose() {
    _drift.dispose();
    super.dispose();
  }

  String _ago(BuildContext context) {
    final s = math.max(
      0,
      DateTime.now().difference(widget.shownSince).inSeconds,
    );
    return s < 60
        ? context.tr('pass.redeem.agoSec', {'s': s})
        : context.tr('pass.redeem.agoMin', {'m': s ~/ 60, 's': s % 60});
  }

  @override
  Widget build(BuildContext context) {
    final stop = widget.stop;
    final lang = I18nScope.of(context).lang;
    final ink = RT.accentForeground;
    final at = widget.redeemedAt.toLocal();
    String two(int n) => n.toString().padLeft(2, '0');
    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          DecoratedBox(decoration: BoxDecoration(gradient: RT.gradientAccent)),
          AnimatedBuilder(
            animation: _drift,
            builder: (_, _) =>
                CustomPaint(painter: _StripePainter(_drift.value)),
          ),
          SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
              child: Column(
                children: [
                  SizedBox(
                    height: 44,
                    child: Row(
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
                            color: ink,
                            letterSpacing: 2.4,
                          ),
                        ),
                        const Spacer(),
                        _CloseButton(
                          background: ink.withValues(alpha: 0.12),
                          color: ink,
                          onTap: () => Navigator.of(context).pop(true),
                        ),
                      ],
                    ),
                  ),
                  Expanded(
                    child: Center(
                      child: SingleChildScrollView(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            ScaleTransition(
                              scale: _drift.drive(const _Breathe()),
                              child: Container(
                                width: 88,
                                height: 88,
                                decoration: BoxDecoration(
                                  color: ink,
                                  shape: BoxShape.circle,
                                ),
                                child: Icon(
                                  Icons.check,
                                  size: 50,
                                  color: RT.accentGlow,
                                ),
                              ),
                            ),
                            const SizedBox(height: 12),
                            Text(
                              context.tr('pass.redeem.done'),
                              textAlign: TextAlign.center,
                              style: rtText(
                                context,
                                family: RTFont.display,
                                size: 34,
                                weight: FontWeight.w700,
                                color: ink,
                              ),
                            ),
                            const SizedBox(height: 14),
                            Container(
                              width: double.infinity,
                              padding: const EdgeInsets.all(18),
                              decoration: BoxDecoration(
                                color: const Color(0xFFFFFAF5),
                                borderRadius: BorderRadius.circular(24),
                              ),
                              child: Column(
                                children: [
                                  const _LiveClock(),
                                  const SizedBox(height: 2),
                                  Text(
                                    fmtDate(DateTime.now(), lang),
                                    style: rtText(
                                      context,
                                      size: 13,
                                      color: const Color(0xFF525252),
                                    ),
                                  ),
                                  const Padding(
                                    padding: EdgeInsets.symmetric(vertical: 12),
                                    child: Divider(
                                      height: 1,
                                      color: Color(0x1F000000),
                                    ),
                                  ),
                                  Text(
                                    stop.venue,
                                    textAlign: TextAlign.center,
                                    style: rtText(
                                      context,
                                      family: RTFont.display,
                                      size: 22,
                                      weight: FontWeight.w700,
                                      color: const Color(0xFF171717),
                                      height: 1.2,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Text(
                                    context.tr('pass.redeem.stopOf', {
                                      'n': stop.position,
                                      'total': widget.total,
                                    }),
                                    style: rtText(
                                      context,
                                      size: 13,
                                      weight: FontWeight.w700,
                                      color: const Color(0xFFC2410C),
                                    ),
                                  ),
                                  const SizedBox(height: 10),
                                  Text(
                                    stop.menu,
                                    textAlign: TextAlign.center,
                                    style: rtText(
                                      context,
                                      size: 18,
                                      weight: FontWeight.w600,
                                      color: const Color(0xFF171717),
                                      height: 1.35,
                                    ),
                                  ),
                                  Text(
                                    thb(stop.storeValueSatang),
                                    style: rtText(
                                      context,
                                      family: RTFont.mono,
                                      size: 13,
                                      color: const Color(0xFF525252),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 12),
                            Text(
                              '${context.tr('pass.wallet.redeemed', {'time': '${two(at.hour)}:${two(at.minute)}:${two(at.second)}'})}'
                              '${widget.passRef == null ? '' : ' · ${widget.passRef}'}',
                              textAlign: TextAlign.center,
                              style: rtText(
                                context,
                                size: 13,
                                weight: FontWeight.w600,
                                color: ink,
                              ),
                            ),
                            const SizedBox(height: 2),
                            AnimatedBuilder(
                              animation: _drift,
                              builder: (context, _) => Text(
                                _ago(context),
                                style: rtText(context, size: 13, color: ink),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (widget.shareUrl != null) ...[
                    Builder(
                      builder: (b) => TextButton.icon(
                        onPressed: () {
                          HapticFeedback.selectionClick();
                          Sharer.text(
                            b,
                            '${context.tr('share.stop', {'n': stop.position, 'total': widget.total})} ${widget.shareUrl}',
                          );
                        },
                        icon: Icon(Icons.ios_share, size: 18, color: ink),
                        label: Text(
                          context.tr('share.cta'),
                          style: rtText(
                            context,
                            size: 14,
                            weight: FontWeight.w700,
                            color: ink,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 4),
                  ],
                  Semantics(
                    button: true,
                    child: GestureDetector(
                      onTap: () => Navigator.of(context).pop(true),
                      child: Container(
                        height: 56,
                        width: double.infinity,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: ink,
                          borderRadius: BorderRadius.circular(18),
                        ),
                        child: Text(
                          context.tr('pass.redeem.continue'),
                          style: rtText(
                            context,
                            size: 16,
                            weight: FontWeight.w700,
                            color: const Color(0xFFFFFAF5),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One slow swell per turn of the stripes.
class _Breathe extends Animatable<double> {
  const _Breathe();
  @override
  double transform(double t) => 1 + 0.08 * math.sin(2 * math.pi * t);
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
      decoration: BoxDecoration(
        color: RT.accentForeground,
        shape: BoxShape.circle,
      ),
    ),
  );
}

/// Drifting diagonal stripes behind the proof.
class _StripePainter extends CustomPainter {
  _StripePainter(this.t);
  final double t;
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()..color = const Color(0xFFFFFFFF).withValues(alpha: 0.18);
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

/// The time now, to the hundredth.
class _LiveClock extends StatefulWidget {
  const _LiveClock();
  @override
  State<_LiveClock> createState() => _LiveClockState();
}

class _LiveClockState extends State<_LiveClock>
    with SingleTickerProviderStateMixin {
  late final Ticker _ticker;

  // Started here: a lazy `late final` that build never reads would not run.
  @override
  void initState() {
    super.initState();
    _ticker = createTicker((_) => setState(() {}))..start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    super.dispose();
  }

  String _p(int n) => n.toString().padLeft(2, '0');
  @override
  Widget build(BuildContext context) {
    final n = DateTime.now();
    return FittedBox(
      fit: BoxFit.scaleDown,
      child: Text.rich(
        key: const Key('proof-clock'),
        TextSpan(
          children: [
            TextSpan(text: '${_p(n.hour)}:${_p(n.minute)}:${_p(n.second)}'),
            TextSpan(
              text: '.${_p(n.millisecond ~/ 10)}',
              style: const TextStyle(fontSize: 22, color: Color(0xFFEA580C)),
            ),
          ],
        ),
        style: const TextStyle(
          fontFamily: RTFont.mono,
          fontWeight: FontWeight.w700,
          fontSize: 46,
          color: Color(0xFF171717),
          height: 1.1,
          fontFeatures: [FontFeature.tabularFigures()],
        ),
      ),
    );
  }
}

/// Slide to confirm: the knob must reach the end (≥92%).
class _SlideToConfirm extends StatefulWidget {
  const _SlideToConfirm({
    super.key,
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
