import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/analytics.dart';
import '../core/ref.dart';
import '../i18n/i18n.dart';
import '../theme/app_theme.dart';
import '../theme/tokens.dart';
import '../widgets/common.dart';
import 'pass_api.dart';
import 'pass_ref_line.dart';
import 'pass_store.dart';
import 'recap_screen.dart';
import 'redeem_screen.dart';
import 'support_line.dart';

String thb(int satang) {
  final baht = satang / 100;
  final s = baht == baht.roundToDouble()
      ? baht.round().toString()
      : baht.toStringAsFixed(2);
  final withCommas = s.replaceAllMapped(
    RegExp(r'\B(?=(\d{3})+(?!\d))'),
    (m) => ',',
  );
  return '฿$withCommas';
}

const _monthsEn = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const _monthsTh = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

String fmtDate(DateTime d, String lang) {
  final l = d.toLocal();
  return lang == 'th'
      ? '${l.day} ${_monthsTh[l.month - 1]} ${l.year + 543}'
      : '${l.day} ${_monthsEn[l.month - 1]} ${l.year}';
}

String fmtTime(DateTime d) {
  final l = d.toLocal();
  return '${l.hour.toString().padLeft(2, '0')}:${l.minute.toString().padLeft(2, '0')}';
}

/// The pass wallet — opened from the link in the purchase email. No account.
class WalletScreen extends StatefulWidget {
  const WalletScreen({super.key, required this.token});
  final String token;
  @override
  State<WalletScreen> createState() => _WalletScreenState();
}

enum _State { loading, ready, missing, offline }

class _WalletScreenState extends State<WalletScreen> {
  PassWallet? _w;
  _State _state = _State.loading;
  int _polls = 0;
  Timer? _timer;
  String _lang = 'en';
  bool _tracked = false;

  static const _pollMax = 20;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final l = I18nScope.of(context).lang;
    if (l != _lang || _w == null && _state == _State.loading) {
      _lang = l;
      _load();
    }
  }

  Future<void> _load() async {
    final r = await PassApi.wallet(widget.token, _lang);
    if (!mounted) return;
    setState(() {
      if (r.ok) {
        _w = r.data;
        _state = _State.ready;
        final w = r.data!;
        PassStore.remember(
          SavedPass(
            token: widget.token,
            titleEn: w.titleEn ?? (_lang == 'th' ? null : w.title),
            titleTh: w.titleTh ?? (_lang == 'th' ? w.title : null),
            status: w.status,
            expiresAt: w.expiresAt,
            buyerName: w.buyerName,
            ref: w.ref,
            stopsRedeemed: w.stops.where((s) => s.redeemedAt != null).length,
            stopsTotal: w.stops.length,
          ),
        );
        if (!_tracked) {
          _tracked = true;
          Analytics.track('pass_wallet_opened', {
            'status': w.status,
            'cached': w.cached,
          }, widget.token);
        }
      } else {
        _state = r.code == 'network'
            ? (_state == _State.ready ? _State.ready : _State.offline)
            : _State.missing;
      }
    });
    // Stripe returns the buyer before the webhook marks the order paid.
    _timer?.cancel();
    if (_w?.status == 'pending' && _polls < _pollMax) {
      _timer = Timer(const Duration(seconds: 3), () {
        _polls++;
        _load();
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _redeem(PassStop stop) async {
    final w = _w!;
    final lang = I18nScope.of(context).lang;
    final ref = await PassRef.current();
    if (!mounted) return;
    final done = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => RedeemScreen(
          token: widget.token,
          stop: stop,
          total: w.stops.length,
          passRef: w.ref,
          shareUrl: w.slug.isEmpty ? null : PassRef.routeUrl(lang, w.slug, ref),
        ),
      ),
    );
    if (done == true) _load();
  }

  @override
  Widget build(BuildContext context) {
    final i18n = I18nScope.of(context);
    return Scaffold(
      body: SafeArea(
        child: switch (_state) {
          _State.loading => Center(
            child: CircularProgressIndicator(color: RT.accent),
          ),
          _State.offline => _Message(
            title: context.tr('pass.common.offlineTitle'),
            body: context.tr('pass.common.offlineBody'),
            footer: const SupportLine(subject: 'Route Pass'),
            action: PrimaryButton(
              label: context.tr('pass.common.tryAgain'),
              expand: false,
              onTap: () {
                setState(() => _state = _State.loading);
                _load();
              },
            ),
          ),
          _State.missing => _Message(
            title: context.tr('pass.common.notFoundTitle'),
            body: context.tr('pass.common.notFoundBody'),
            footer: const SupportLine(subject: 'Route Pass'),
            action: SoftButton(
              label: context.tr('pass.common.close'),
              onTap: () => Navigator.of(context).maybePop(),
            ),
          ),
          _State.ready => _body(context, i18n),
        },
      ),
    );
  }

  Widget _body(BuildContext context, I18n i18n) {
    final w = _w!;
    final lang = i18n.lang;
    final total = w.stops.length;
    final done = w.stops.where((s) => s.redeemedAt != null).length;
    final redeemedValue = w.stops
        .where((s) => s.redeemedAt != null)
        .fold<int>(0, (a, s) => a + s.storeValueSatang);
    final pending = w.status == 'pending';
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 40),
      children: [
        Row(
          children: [
            GestureDetector(
              onTap: () => Navigator.of(context).maybePop(),
              behavior: HitTestBehavior.opaque,
              child: SizedBox(
                width: 44,
                height: 44,
                child: Icon(
                  Icons.arrow_back_ios_new,
                  size: 18,
                  color: RT.foreground,
                ),
              ),
            ),
            Text(
              'ROUTTE',
              style: rtText(
                context,
                family: RTFont.logo,
                size: 16,
                weight: FontWeight.w500,
                letterSpacing: 1.1,
                latinOnly: true,
              ),
            ),
            const Spacer(),
            GlassChip(
              label: lang == 'th' ? 'EN' : 'ไทย',
              active: false,
              onTap: () => i18n.setLang(lang == 'th' ? 'en' : 'th'),
            ),
          ],
        ),
        const SizedBox(height: 14),
        Eyebrow('${context.tr('pass.wallet.title')} · ${w.area}'),
        const SizedBox(height: 8),
        Text(
          w.title,
          style: rtText(
            context,
            family: RTFont.display,
            size: 30,
            weight: FontWeight.w700,
            height: 1.1,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          [
            if (w.buyerName != null && w.buyerName!.isNotEmpty)
              context.tr('pass.wallet.hello', {'name': w.buyerName}),
            if (w.expiresAt != null)
              context.tr('pass.wallet.validUntil', {
                'date': fmtDate(w.expiresAt!, lang),
              })
            else if (w.validFrom != null)
              context.tr('pass.wallet.validFrom', {
                'date': fmtDate(w.validFrom!, lang),
              }),
          ].join(' · '),
          style: rtText(context, size: 13, color: RT.mutedForeground),
        ),
        if (w.ref != null) ...[
          const SizedBox(height: 4),
          PassRefLine(passRef: w.ref!),
        ],
        if (w.cached) ...[
          const SizedBox(height: 14),
          _Panel(
            tint: true,
            child: Row(
              children: [
                Icon(Icons.cloud_off_outlined, size: 18, color: RT.accent),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    context.tr('pass.common.offlineSaved'),
                    style: rtText(context, size: 13, height: 1.4),
                  ),
                ),
              ],
            ),
          ),
        ],
        if (pending) ...[
          const SizedBox(height: 16),
          _Panel(
            tint: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    if (_polls < _pollMax)
                      Padding(
                        padding: const EdgeInsets.only(right: 10),
                        child: SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: RT.accent,
                          ),
                        ),
                      ),
                    Expanded(
                      child: Text(
                        context.tr('pass.wallet.pendingTitle'),
                        style: rtText(
                          context,
                          family: RTFont.display,
                          size: 15,
                          weight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  context.tr(
                    _polls < _pollMax
                        ? 'pass.wallet.pendingBody'
                        : 'pass.wallet.pendingLate',
                  ),
                  style: rtText(context, size: 13, color: RT.mutedForeground),
                ),
              ],
            ),
          ),
        ] else if (!w.usable) ...[
          const SizedBox(height: 16),
          _Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.tr('pass.wallet.status.${w.status}'),
                  style: rtText(
                    context,
                    family: RTFont.display,
                    size: 15,
                    weight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  context.tr('pass.wallet.statusHelp'),
                  style: rtText(context, size: 13, color: RT.mutedForeground),
                ),
              ],
            ),
          ),
        ],
        const SizedBox(height: 16),
        _Panel(
          bg: RT.card,
          child: Column(
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Flexible(
                    child: Text(
                      context.tr('pass.wallet.progress', {
                        'done': done,
                        'total': total,
                      }),
                      style: rtText(
                        context,
                        family: RTFont.display,
                        size: 14,
                        weight: FontWeight.w700,
                      ),
                    ),
                  ),
                  Text(
                    '${thb(redeemedValue)} / ${thb(w.storeValueSatang)}',
                    style: rtText(
                      context,
                      family: RTFont.mono,
                      size: 12,
                      color: RT.mutedForeground,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  for (var i = 0; i < w.stops.length; i++) ...[
                    if (i > 0) const SizedBox(width: 6),
                    Expanded(
                      child: Container(
                        height: 6,
                        decoration: BoxDecoration(
                          gradient: w.stops[i].redeemedAt != null
                              ? RT.gradientAccent
                              : null,
                          color: w.stops[i].redeemedAt != null
                              ? null
                              : RT.border,
                          borderRadius: BorderRadius.circular(3),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 20),
        for (final s in w.stops) ...[
          _StopCard(
            stop: s,
            wallet: w,
            token: widget.token,
            lang: lang,
            onRedeem: w.usable ? () => _redeem(s) : null,
            onNote: _load,
          ),
          const SizedBox(height: 16),
        ],
        if (done > 0 && w.stops.isNotEmpty) ...[
          const SizedBox(height: 8),
          PrimaryButton(
            label: context.tr(
              done == total
                  ? 'pass.wallet.recapDone'
                  : 'pass.wallet.recapPartial',
            ),
            icon: Icons.auto_awesome_mosaic_outlined,
            height: 56,
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                fullscreenDialog: true,
                builder: (_) => RecapScreen(wallet: w),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _Panel extends StatelessWidget {
  const _Panel({required this.child, this.tint = false, this.bg});
  final Widget child;
  final bool tint;
  final Color? bg;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: tint
          ? RT.accent.withValues(alpha: 0.1)
          : (bg ?? Colors.transparent),
      borderRadius: BorderRadius.circular(16),
      border: Border.all(
        color: tint ? RT.accent.withValues(alpha: 0.4) : RT.border,
      ),
    ),
    child: child,
  );
}

class _Message extends StatelessWidget {
  const _Message({
    required this.title,
    required this.body,
    required this.action,
    this.footer,
  });
  final String title, body;
  final Widget action;
  final Widget? footer;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            title,
            textAlign: TextAlign.center,
            style: rtText(
              context,
              family: RTFont.display,
              size: 22,
              weight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            body,
            textAlign: TextAlign.center,
            style: rtText(
              context,
              size: 14,
              color: RT.mutedForeground,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 24),
          action,
          if (footer != null) ...[const SizedBox(height: 8), footer!],
        ],
      ),
    ),
  );
}

class _StopCard extends StatelessWidget {
  const _StopCard({
    required this.stop,
    required this.wallet,
    required this.token,
    required this.lang,
    required this.onRedeem,
    required this.onNote,
  });
  final PassStop stop;
  final PassWallet wallet;
  final String token, lang;
  final VoidCallback? onRedeem;
  final VoidCallback onNote;

  Future<void> _directions() async {
    final q = stop.lat != null && stop.lng != null
        ? '${stop.lat},${stop.lng}'
        : Uri.encodeComponent('${stop.venue} ${wallet.city}');
    await launchUrl(
      Uri.parse('https://maps.apple.com/?daddr=$q'),
      mode: LaunchMode.externalApplication,
    );
  }

  @override
  Widget build(BuildContext context) {
    final done = stop.redeemedAt != null;
    return Container(
      decoration: BoxDecoration(
        color: done ? RT.accent.withValues(alpha: 0.05) : RT.surface2,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(
          color: done ? RT.accent.withValues(alpha: 0.4) : RT.border,
        ),
      ),
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _Thumb(url: stop.photoUrl, position: stop.position),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Flexible(
                          child: Text(
                            '${context.tr('pass.wallet.stopN', {'n': stop.position})} · ${stop.timeSlot}',
                            style: rtText(
                              context,
                              family: RTFont.mono,
                              size: 11,
                              weight: FontWeight.w500,
                              color: RT.accent,
                              letterSpacing: 1.4,
                            ),
                          ),
                        ),
                        if (done)
                          Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.check, size: 13, color: RT.accent),
                              const SizedBox(width: 3),
                              Text(
                                context.tr('pass.wallet.redeemedBadge'),
                                style: rtText(
                                  context,
                                  size: 11,
                                  weight: FontWeight.w600,
                                  color: RT.accent,
                                ),
                              ),
                            ],
                          ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      stop.title,
                      style: rtText(
                        context,
                        family: RTFont.display,
                        size: 19,
                        weight: FontWeight.w700,
                        height: 1.2,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        Icon(Icons.place_outlined, size: 13, color: RT.accent),
                        const SizedBox(width: 4),
                        Expanded(
                          child: Text(
                            stop.venue,
                            style: rtText(
                              context,
                              size: 13,
                              color: RT.mutedForeground,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.only(left: 12),
            decoration: BoxDecoration(
              border: Border(
                left: BorderSide(
                  color: RT.accent.withValues(alpha: 0.6),
                  width: 2,
                ),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Eyebrow(context.tr('pass.wallet.menu')),
                const SizedBox(height: 4),
                Text(
                  '${stop.menu} · ${context.tr('pass.wallet.value', {'value': thb(stop.storeValueSatang)})}',
                  style: rtText(context, size: 14, height: 1.4),
                ),
              ],
            ),
          ),
          if (stop.why.isNotEmpty) ...[
            const SizedBox(height: 16),
            Eyebrow(context.tr('pass.wallet.why')),
            const SizedBox(height: 4),
            Text(
              stop.why,
              style: rtText(
                context,
                size: 14,
                color: RT.foreground.withValues(alpha: 0.85),
                height: 1.5,
              ),
            ),
          ],
          const SizedBox(height: 16),
          done
              ? Container(
                  height: 48,
                  width: double.infinity,
                  alignment: Alignment.center,
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  decoration: BoxDecoration(
                    color: RT.accent.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: RT.accent.withValues(alpha: 0.4)),
                  ),
                  child: Text(
                    context.tr('pass.wallet.redeemed', {
                      'time': fmtTime(stop.redeemedAt!),
                    }),
                    textAlign: TextAlign.center,
                    style: rtText(
                      context,
                      size: 13,
                      weight: FontWeight.w700,
                      color: RT.accent,
                    ),
                  ),
                )
              : PrimaryButton(
                  label: context.tr('pass.wallet.redeem'),
                  height: 48,
                  onTap: onRedeem,
                ),
          const SizedBox(height: 10),
          SoftButton(
            label: context.tr('pass.wallet.directions'),
            icon: Icons.navigation_outlined,
            onTap: _directions,
          ),
          if (done)
            _Guestbook(
              token: token,
              stop: stop,
              initial: wallet.notes[stop.id] ?? '',
              onSaved: onNote,
            ),
        ],
      ),
    );
  }
}

class _Thumb extends StatelessWidget {
  const _Thumb({required this.url, required this.position});
  final String? url;
  final int position;
  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(14),
    child: SizedBox(
      width: 64,
      height: 64,
      child: url != null
          ? Image.network(
              url!,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) => _fallback(context),
            )
          : _fallback(context),
    ),
  );
  Widget _fallback(BuildContext context) => Container(
    color: RT.surface3,
    alignment: Alignment.center,
    child: Text(
      '$position',
      style: rtText(
        context,
        family: RTFont.display,
        size: 22,
        weight: FontWeight.w700,
        color: RT.accent,
      ),
    ),
  );
}

class _Guestbook extends StatefulWidget {
  const _Guestbook({
    required this.token,
    required this.stop,
    required this.initial,
    required this.onSaved,
  });
  final String token, initial;
  final PassStop stop;
  final VoidCallback onSaved;
  @override
  State<_Guestbook> createState() => _GuestbookState();
}

class _GuestbookState extends State<_Guestbook> {
  late final _c = TextEditingController(text: widget.initial);
  late bool _editing = widget.initial.isEmpty;
  bool _busy = false;
  String? _err;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() {
      _busy = true;
      _err = null;
    });
    final r = await PassApi.addNote(widget.token, widget.stop.id, _c.text);
    if (!mounted) return;
    setState(() {
      _busy = false;
      if (r.ok) {
        _editing = false;
      } else {
        _err = r.code;
      }
    });
    if (r.ok) widget.onSaved();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(top: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: RT.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            context.tr('pass.wallet.guestbook'),
            style: rtText(
              context,
              family: RTFont.mono,
              size: 11,
              weight: FontWeight.w700,
              color: RT.accent,
              letterSpacing: 1.6,
            ),
          ),
          if (_editing) ...[
            const SizedBox(height: 4),
            Text(
              context.tr('pass.wallet.guestbookHint'),
              style: rtText(context, size: 13, color: RT.mutedForeground),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: _c,
              maxLength: 280,
              minLines: 3,
              maxLines: 4,
              cursorColor: RT.accent,
              onChanged: (_) => setState(() {}),
              style: rtText(context, size: 15),
              decoration: InputDecoration(
                hintText: context.tr('pass.wallet.notePlaceholder'),
                hintStyle: rtText(context, size: 15, color: RT.mutedForeground),
                filled: true,
                fillColor: RT.surface2,
                counterStyle: rtText(
                  context,
                  family: RTFont.mono,
                  size: 11,
                  color: RT.mutedForeground,
                ),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: RT.border),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: RT.border),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: RT.accent),
                ),
              ),
            ),
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerRight,
              child: PrimaryButton(
                label: context.tr('pass.wallet.noteSend'),
                expand: false,
                height: 44,
                busy: _busy,
                onTap: _c.text.trim().isEmpty ? null : _send,
              ),
            ),
            if (_err != null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  context.tr('pass.err.$_err'),
                  style: rtText(
                    context,
                    size: 13,
                    color: const Color(0xFFFCA5A5),
                  ),
                ),
              ),
          ] else ...[
            const SizedBox(height: 8),
            Text(
              '“${_c.text}”',
              style: rtText(
                context,
                size: 14,
                style: FontStyle.italic,
                color: RT.foreground.withValues(alpha: 0.9),
              ),
            ),
            const SizedBox(height: 4),
            Text(
              context.tr('pass.wallet.noteSaved'),
              style: rtText(context, size: 13, color: RT.accent),
            ),
            GestureDetector(
              onTap: () => setState(() => _editing = true),
              behavior: HitTestBehavior.opaque,
              child: Container(
                height: 44,
                alignment: Alignment.centerLeft,
                child: Text(
                  context.tr('pass.wallet.noteEdit'),
                  style: rtText(
                    context,
                    size: 13,
                    weight: FontWeight.w700,
                    color: RT.mutedForeground,
                  ),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
