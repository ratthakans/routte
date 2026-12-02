import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { X, Loader2, CheckCircle2, XCircle, ScanLine, Check, AlertTriangle } from 'lucide-react';
import { useQrScanner } from '@/hooks/useQrScanner';
import {
  parseToken, localizeValue, verifyRedemption, confirmRedemption, voidRedemption, requestCharge, awaitChargeResult, cancelCharge, getChargeStatus, reasonText,
  type Verdict, type Venue,
} from '@/lib/merchant';

const MAX_CHARGE = 100000; // ฿ — mirrors POS_MAX_CHARGE in request-charge
const MIN_CHARGE = 10;     // ฿ — mirrors MIN_CHARGE in request-charge (never below 10)
// A venue gives up one thing on a bill paid through Routte: the 10% GP
// (decided 2026-09-26). There is no automatic member discount — a perk is the
// venue's own choice, set in Perks. The fee arrives as a prop because
// request-charge reads each venue's stored commission_pct.
const round2 = (n: number) => Math.round(n * 100) / 100;

// 'amount' sits between scanning and verifying: staff scan the passport first,
// then type the bill. Typing a number into a keypad laid over a live camera —
// which is what the old amount-first order required — is not how anyone works a
// counter.
type Phase = 'scanning' | 'amount' | 'verifying' | 'verdict' | 'confirming' | 'done' | 'paydone' | 'awaiting';
type Mode = 'perk' | 'pay';
type Outcome = { status: 'succeeded' | 'declined' | 'failed' | 'timeout' | 'unknown' | (string & {}); failure_reason?: string };

interface Props {
  venue: Venue;
  onClose: () => void;
  onRecorded: () => void;
  /** The venue's real commission rate. Undefined until it loads — the split is
   *  hidden rather than guessed, because a wrong payout figure is worse than
   *  no payout figure. */
  commissionPct?: number;
}

const MerchantScan = ({ venue, onClose, onRecorded, commissionPct }: Props) => {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>('scanning');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState<string | null>(null);
  // Charge-only: scanning always bills the member's saved card. mode is fixed to
  // 'pay'; the perk (scan-to-save) path stays in code but is unreachable.
  const [mode] = useState<Mode>('pay');
  const [payAmount, setPayAmount] = useState('');
  // unknown: the terminal couldn't establish whether the card was charged. The
  // charge id is kept so staff can re-check instead of charging again.
  const [payResult, setPayResult] = useState<{ ok: boolean; unknown?: boolean; cancelled?: boolean; amount?: number; member_name?: string; card_last4?: string; message?: string } | null>(null);

  // Refs so the (stable) scanner callback always sees the current values.
  const modeRef = useRef<Mode>('pay');
  modeRef.current = mode;
  // The passport token captured by the scan, held while staff type the bill.
  const scannedTokenRef = useRef<string | null>(null);
  // The charge we're waiting on — must be voided server-side if staff bail out.
  const chargeIdRef = useRef<string | null>(null);
  // The charge submitCharge is still waiting on. Cleared when staff cancel, so
  // the wait's late answer (our own cancel landing) doesn't overwrite the
  // outcome the cancel already reported.
  const awaitingIdRef = useRef<string | null>(null);
  // Staff tapped Cancel: a cancel that lands is "cancelled", not "timed out".
  const staffCancelledRef = useRef(false);
  // A charge request is on the wire or being awaited. Set synchronously on the
  // first tap — React state would lag a second tap landing in the same frame —
  // so one tap can only ever send one request-charge.
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  // Identifies the current request. Bumped when staff leave the amount screen
  // (scan again / close) so a reply that arrives late is recognised as stale.
  const attemptRef = useRef(0);

  // Who/what the pending charge is for, so a re-check can still name them.
  const chargeInfoRef = useRef<{ amount: number; member_name?: string }>({ amount: 0 });

  const noteTimer = useRef<ReturnType<typeof setTimeout>>();
  const flashNote = useCallback((msg: string, ms: number) => {
    clearTimeout(noteTimer.current);
    setNote(msg);
    noteTimer.current = setTimeout(() => setNote(null), ms);
  }, []);
  useEffect(() => () => clearTimeout(noteTimer.current), []);

  const handleResult = useCallback(async (raw: string) => {
    // Foreign codes are filtered by the scanner (accept below) and never reach
    // here; this is only a guard.
    const token = parseToken(raw);
    if (!token) return;

    if (modeRef.current === 'pay') {
      // Scan first, bill second. The token is good for three minutes, which is
      // what makes this order possible at all.
      scannedTokenRef.current = token;
      setPayAmount('');
      setPhase('amount');
      return;
    }

    setPhase('verifying');
    const v = await verifyRedemption(token, venue.id);
    setVerdict(v);
    setPhase('verdict');
  }, [venue.id]);

  /**
   * The terminal stopped waiting on a charge: cancel it, then report what the
   * row actually says. cancel-charge refuses (409) a charge the member already
   * acted on ('not_pending') or that Stripe already holds ('processing'), and a
   * network failure tells us nothing — in every one of those cases the charge
   * may still be live, so read it back rather than calling it dead. Reporting
   * "timed out" for a charge that is still payable is how a customer gets
   * charged twice.
   */
  const settleAbandoned = async (chargeId: string): Promise<Outcome> => {
    const cancel = await cancelCharge(chargeId);
    // Our cancel landed: pending → declined by us. Nothing can charge it now.
    if (cancel.ok) return { status: 'timeout' };
    const row = await getChargeStatus(chargeId);
    if (!row) return { status: 'unknown' };
    if (row.status === 'succeeded') return { status: 'succeeded' };
    if (row.status === 'failed') return { status: 'failed', failure_reason: row.failure_reason ?? undefined };
    if (row.status === 'declined') {
      // An earlier cancel of ours may have landed with its reply lost.
      return row.failure_reason === 'merchant_cancelled' ? { status: 'timeout' } : { status: 'declined' };
    }
    // pending / charging / processing (or anything new): still in flight.
    return { status: 'unknown' };
  };

  const showOutcome = (o: Outcome) => {
    const { amount: chargedAmt, member_name } = chargeInfoRef.current;
    if (o.status === 'unknown') {
      // Keep chargeIdRef: Retry re-checks it, and closing still cancels it.
      setPayResult({ ok: false, unknown: true, amount: chargedAmt, member_name, message: t('merchant.scan.statusUnknown') });
      setPhase('paydone');
      return;
    }
    chargeIdRef.current = null;
    if (o.status === 'succeeded') {
      setPayResult({ ok: true, amount: chargedAmt, member_name });
    } else if (o.status === 'timeout' && staffCancelledRef.current) {
      setPayResult({ ok: false, cancelled: true, amount: chargedAmt, member_name, message: t('merchant.scan.nothingCharged') });
    } else {
      // Never fall back to "card declined" for a status we don't recognise —
      // that sends staff to charge the customer a second time. Say plainly
      // that the outcome is unknown instead.
      const msg = o.status === 'declined' ? t('merchant.scan.memberDeclined')
        : o.status === 'timeout' ? t('merchant.scan.timedOut')
        : o.status === 'failed' ? t('merchant.scan.cardDeclined')
        : t('merchant.scan.statusUnknown');
      setPayResult({ ok: false, message: msg });
    }
    setPhase('paydone');
  };

  /** "Outcome unknown" → Retry: try the cancel again and re-read the row. */
  const recheckCharge = async () => {
    const id = chargeIdRef.current;
    if (!id) return;
    setPhase('verifying');
    const o = await settleAbandoned(id);
    if (chargeIdRef.current !== id) return;
    showOutcome(o);
  };

  /** Cancel on the waiting screen: cancel the charge, then report what really
   *  happened — the member may have approved a moment before the tap. */
  const cancelAwaiting = async () => {
    const id = chargeIdRef.current;
    if (!id) { closeScan(); return; }
    awaitingIdRef.current = null;
    staffCancelledRef.current = true;
    setPhase('verifying');
    const o = await settleAbandoned(id);
    if (chargeIdRef.current !== id) return; // closed meanwhile
    showOutcome(o);
  };

  /** Send the charge request for the passport we already scanned. */
  const submitCharge = async () => {
    const token = scannedTokenRef.current;
    if (!token) { setPhase('scanning'); start(); return; }
    const amt = parseFloat(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      flashNote(t('merchant.scan.enterBillFirst'), 1800); return;
    }
    if (amt < MIN_CHARGE) {
      flashNote(t('merchant.scan.reason.amount_out_of_range'), 1800); return;
    }
    if (amt > MAX_CHARGE) {
      flashNote(t('merchant.scan.amountTooHigh'), 1800); return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    const attempt = ++attemptRef.current;
    try {
      setPhase('verifying');
      const req = await requestCharge(token, venue.id, amt);
      // Staff left this screen while the request was out, or another charge is
      // already awaited: this reply belongs to nothing on screen. Don't let it
      // replace the current screen — and if it created a charge, release it so
      // the member can't approve a bill the shop has abandoned.
      if (attemptRef.current !== attempt || awaitingIdRef.current) {
        if (req.ok && req.charge_id && req.charge_id !== chargeIdRef.current) void cancelCharge(req.charge_id);
        return;
      }
      if (!req.ok || !req.charge_id) {
        // request-charge answers with a bare reason code and no message, so this
        // was rendering literals like "expired_or_used" at the counter. The
        // friendly strings already existed — they were only wired into the perk
        // path.
        // The code (req.error) first: req.message is English prose for the
        // codes that carry one (no_card, amount_out_of_range).
        setPayResult({ ok: false, message: reasonText(t, req.error) || reasonText(t, req.message) || t('merchant.scan.couldNotStartCharge') });
        setPhase('paydone');
        return;
      }
      // Money doesn't move until the member approves on their phone.
      chargeIdRef.current = req.charge_id;
      awaitingIdRef.current = req.charge_id;
      staffCancelledRef.current = false;
      // Show what the card is actually charged, and take it from the server's
      // reply rather than re-deriving it here — the server rounds, and staff
      // should never read a figure that differs from the member's screen.
      const chargedAmt = Number((req as any).amount ?? charged);
      setPayResult({ ok: false, member_name: req.member_name, amount: chargedAmt, message: 'awaiting' });
      setPhase('awaiting');
      chargeInfoRef.current = { amount: chargedAmt, member_name: req.member_name };
      let outcome: Outcome = await awaitChargeResult(req.charge_id);
      // Staff closed the scanner while we waited — closeScan already cancelled —
      // or tapped Cancel, which reports its own outcome.
      if (chargeIdRef.current !== req.charge_id || awaitingIdRef.current !== req.charge_id) return;
      awaitingIdRef.current = null;
      if (outcome.status === 'timeout') outcome = await settleAbandoned(req.charge_id);
      showOutcome(outcome);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  // Same arithmetic as request-charge: the member pays the bill, the venue
  // receives the bill less Routte's fee.
  const bill = parseFloat(payAmount);
  const billValid = Number.isFinite(bill) && bill >= MIN_CHARGE && bill <= MAX_CHARGE;
  const billTooLow = Number.isFinite(bill) && bill > 0 && bill < MIN_CHARGE;
  const charged = billValid ? round2(bill) : 0;
  const feeKnown = typeof commissionPct === 'number';
  const fee = billValid && feeKnown ? round2(bill * commissionPct! / 100) : 0;
  const payout = billValid && feeKnown ? round2(bill - fee) : 0;

  // A foreign QR (a menu, a Wi-Fi code) is ignored with the camera still
  // running — restarting getUserMedia for it looped for as long as the code
  // stayed in frame.
  const { videoRef, canvasRef, start, stop, state, error } = useQrScanner(handleResult, {
    accept: (raw) => !!parseToken(raw),
    onReject: () => flashNote(t('merchant.scan.notCode'), 1500),
  });

  useEffect(() => { start(); return () => stop(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A previewed-but-not-confirmed redemption ('verdict' phase) is 'verified' in
  // the DB — void it so it stops counting against the member's daily limit.
  // A failed void leaves the perk counting against the member's daily limit
  // until the stale sweep — staff should know, since the member may ask why.
  // A toast, because closeScan unmounts this screen before the RPC returns.
  const dropPending = () => {
    if (phase === 'verdict' && verdict?.ok && verdict.redemption_id) {
      void voidRedemption(verdict.redemption_id).then((r) => {
        if (!r.ok) toast.error(t('merchant.scan.voidFailed', { defaultValue: "Couldn't release that perk — it will clear on its own shortly." }));
      });
    }
  };
  const rescan = () => { dropPending(); setVerdict(null); setAmount(''); setPhase('scanning'); start(); };
  const closeScan = () => {
    attemptRef.current++;
    dropPending();
    // Awaiting-approval charge: void it server-side so the member can't approve
    // a bill the shop already abandoned (best-effort; expires server-side too).
    if (chargeIdRef.current) { void cancelCharge(chargeIdRef.current); chargeIdRef.current = null; }
    stop(); onClose();
  };

  const confirm = async () => {
    if (!verdict?.redemption_id) return;
    setPhase('confirming');
    const amt = amount ? parseFloat(amount) : undefined;
    const res = await confirmRedemption(verdict.redemption_id, Number.isFinite(amt as number) && (amt as number) > 0 ? amt : undefined);
    if (res.ok) { setPhase('done'); onRecorded(); setTimeout(onClose, 1100); }
    else { setVerdict({ ...verdict, ok: false, reason: res.reason }); setPhase('verdict'); }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black flex flex-col">
      {/* Camera */}
      <div className="relative flex-1 overflow-hidden">
        <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" muted playsInline />
        <canvas ref={canvasRef} className="hidden" />

        {/* frame guide */}
        {phase === 'scanning' && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-64 h-64 rounded-3xl border-2 border-white/70 relative">
              <motion.div
                className="absolute left-2 right-2 h-0.5 bg-accent shadow-[0_0_12px_hsl(var(--accent))]"
                animate={{ top: ['8%', '92%', '8%'] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
              />
            </div>
          </div>
        )}

        <button
          onClick={phase === 'awaiting' ? cancelAwaiting : closeScan}
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
          className="absolute right-4 w-11 h-11 rounded-full bg-black/50 backdrop-blur flex items-center justify-center text-white"
          aria-label={phase === 'awaiting' ? t('merchant.scan.cancelCharge') : t('merchant.common.close')}
        >
          <X className="w-5 h-5" />
        </button>

        <div style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }} className="absolute left-4 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur text-white text-xs font-mono-data flex items-center gap-1.5">
          <ScanLine className="w-3.5 h-3.5 text-accent" /> {venue.name}
        </div>

        {/* Charge mode is scan-first: nothing overlays the camera except the
            instruction, so staff can aim with both hands and read the frame. */}
        {phase === 'scanning' && mode === 'pay' && (
          <div className="absolute bottom-10 left-6 right-6">
            <p className="text-center text-white/80 text-sm">{t('merchant.scan.showPassport')}</p>
          </div>
        )}

        {/* Passport captured — now the bill, on a plain screen with the camera
            out of the way. */}
        {phase === 'amount' && (
          <div className="absolute inset-0 flex flex-col bg-background px-6 pt-[max(4.5rem,calc(env(safe-area-inset-top)+3rem))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {/* The panel covers the screen's close button, so it carries its own —
                a customer who walks away mid-flow must not strand the till. */}
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-2 text-accent">
                <Check className="w-4 h-4" />
                <span className="text-xs font-mono-data uppercase tracking-[0.18em]">{t('merchant.scan.passportScanned')}</span>
              </div>
              <button
                onClick={closeScan}
                aria-label={t('merchant.common.close')}
                className="w-11 h-11 -mr-2 flex items-center justify-center text-muted-foreground"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs font-mono-data uppercase tracking-[0.2em] text-muted-foreground mb-3">
              {t('merchant.scan.billAmount')}
            </p>
            <div className="flex items-center gap-3">
              <span className="text-4xl font-display font-bold text-muted-foreground">฿</span>
              <input
                type="number" inputMode="decimal" min="0" autoFocus
                value={payAmount} onChange={(e) => setPayAmount(e.target.value)}
                placeholder="0"
                className="flex-1 min-w-0 h-16 bg-transparent text-4xl font-display font-bold text-foreground placeholder:text-muted-foreground/30 focus:outline-none"
              />
            </div>
            <div className="h-px bg-border mt-1" />

            {/* Show the split before staff commit to it — the venue is giving up
                15% and should see that as numbers, not a percentage they have to
                work out at the counter. */}
            {billValid && (
              <div className="mt-5 rounded-2xl border border-border surface-2 p-4 space-y-2">
                <div className="flex justify-between text-[13px]">
                  <span className="text-muted-foreground">{t('merchant.scan.memberPays')}</span>
                  <span className="font-display font-bold text-foreground tabular-nums">฿{charged.toLocaleString()}</span>
                </div>
                {feeKnown && (
                  <>
                    <div className="flex justify-between text-[13px]">
                      <span className="text-muted-foreground">{t('merchant.scan.routteFee', { pct: commissionPct })}</span>
                      <span className="text-muted-foreground tabular-nums">−฿{fee.toLocaleString()}</span>
                    </div>
                    <div className="h-px bg-border" />
                    <div className="flex justify-between text-sm">
                      <span className="font-semibold text-foreground">{t('merchant.scan.youReceive')}</span>
                      <span className="font-display font-bold text-foreground tabular-nums">฿{payout.toLocaleString()}</span>
                    </div>
                  </>
                )}
              </div>
            )}

            {billTooLow && !note && <p className="text-[12px] text-muted-foreground mt-3">{t('merchant.scan.reason.amount_out_of_range')}</p>}
            {note && <p className="text-[12px] text-destructive mt-3">{note}</p>}

            <div className="mt-auto flex flex-col gap-2">
              <button
                onClick={submitCharge}
                disabled={!billValid || submitting}
                className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm disabled:opacity-40"
              >
                {/* Bill first: this is the last thing read before money moves, and
                    it must echo what was typed. Showing only the discounted
                    figure meant staff typed 1000 and the button said 900. */}
                {billValid
                  ? t('merchant.scan.requestCharge', { bill: bill.toLocaleString(), amount: charged.toLocaleString() })
                  : t('merchant.scan.enterBillFirst')}
              </button>
              <button
                onClick={() => { attemptRef.current++; scannedTokenRef.current = null; setPayAmount(''); setNote(null); setPhase('scanning'); start(); }}
                className="w-full h-11 text-[13px] text-muted-foreground"
              >
                {t('merchant.scan.scanAgain')}
              </button>
            </div>
          </div>
        )}

        {(state === 'starting' || phase === 'verifying') && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <Loader2 className="w-8 h-8 animate-spin text-white" />
          </div>
        )}
        {phase === 'awaiting' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 px-8 text-center">
            <Loader2 className="w-9 h-9 animate-spin text-accent" />
            <p className="text-white font-display font-bold text-lg mt-4">{t('merchant.scan.waiting', { name: payResult?.member_name || t('merchant.scan.theMember') })}</p>
            <p className="text-white/70 text-sm mt-1">{t('merchant.scan.confirming', { amount: (payResult?.amount || 0).toLocaleString() })}</p>
            <button onClick={cancelAwaiting} className="mt-6 px-6 h-11 rounded-xl border border-white/30 text-white font-semibold text-sm">
              {t('merchant.scan.cancelCharge')}
            </button>
          </div>
        )}
        {note && (
          <div className="absolute bottom-6 left-0 right-0 flex justify-center">
            <span className="px-3 py-1.5 rounded-full bg-black/70 text-white text-xs">{note}</span>
          </div>
        )}
        {/* pointer-events-none: this overlay renders after the close button, so
            without it the whole screen swallows taps and a camera-permission
            error leaves staff with no way back but force-quitting — mid-sale,
            with a customer waiting. */}
        {error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center gap-4 pointer-events-none">
            <p className="text-white/90 text-sm">{t('merchant.scan.cameraBlocked')}</p>
            <button
              onClick={closeScan}
              className="pointer-events-auto px-5 h-11 rounded-xl border border-white/30 text-white text-sm font-semibold"
            >
              {t('merchant.common.close')}
            </button>
          </div>
        )}
      </div>

      {/* Charge result sheet */}
      {phase === 'paydone' && payResult && (
        <motion.div
          initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          className="bg-card rounded-t-3xl p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          {payResult.ok ? (
            <div className="flex flex-col items-center py-2 text-center">
              <CheckCircle2 className="w-12 h-12 text-emerald-400" />
              <p className="text-3xl font-display font-bold text-foreground mt-3 tabular-nums">฿{(payResult.amount || 0).toLocaleString()}</p>
              <p className="text-sm text-muted-foreground mt-1">
                {t('merchant.scan.chargedTo', { name: payResult.member_name || t('merchant.common.member') })}{payResult.card_last4 ? ` · Visa ····${payResult.card_last4}` : ''}
              </p>
              <p className="text-xs text-muted-foreground mt-2">{t('merchant.scan.stripeBalance')}</p>
            </div>
          ) : payResult.unknown ? (
            // Not "Charge failed": it may well have gone through. Amber, the
            // amount and who it was for, and no New charge button until it's
            // resolved — only Retry.
            <div className="flex flex-col items-center py-2 text-center">
              <AlertTriangle className="w-12 h-12 text-amber-400" />
              <p className="text-3xl font-display font-bold text-foreground mt-3 tabular-nums">฿{(payResult.amount || 0).toLocaleString()}</p>
              {payResult.member_name && <p className="text-sm text-muted-foreground mt-1">{payResult.member_name}</p>}
              <p className="text-sm text-foreground mt-3 max-w-[300px]">{payResult.message}</p>
            </div>
          ) : payResult.cancelled ? (
            <div className="flex flex-col items-center py-2 text-center">
              <XCircle className="w-12 h-12 text-muted-foreground" />
              <p className="text-base font-display font-bold text-foreground mt-3">{t('merchant.scan.chargeCancelled')}</p>
              <p className="text-sm text-muted-foreground mt-1">{payResult.message}</p>
            </div>
          ) : (
            <div className="flex flex-col items-center py-2 text-center">
              <XCircle className="w-12 h-12 text-red-400" />
              <p className="text-base font-display font-bold text-foreground mt-3">{t('merchant.scan.chargeFailed')}</p>
              <p className="text-sm text-muted-foreground mt-1">{payResult.message}</p>
            </div>
          )}
          <div className="flex gap-2 mt-5">
            {payResult.unknown ? (
              <button onClick={recheckCharge}
                className="flex-1 h-12 rounded-xl border border-border text-foreground font-semibold text-sm">
                {t('common.retry')}
              </button>
            ) : (
              <button onClick={() => { setPayResult(null); setPayAmount(''); setPhase('scanning'); start(); }}
                className="flex-1 h-12 rounded-xl border border-border text-foreground font-semibold text-sm">
                {t('merchant.scan.newCharge')}
              </button>
            )}
            <button onClick={closeScan} className="flex-1 h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm">
              {t('merchant.common.done')}
            </button>
          </div>
        </motion.div>
      )}

      {/* Verdict sheet */}
      {(phase === 'verdict' || phase === 'confirming' || phase === 'done') && verdict && (
        <motion.div
          initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          className="bg-card rounded-t-3xl p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        >
          {phase === 'done' ? (
            <div className="flex flex-col items-center py-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-400" />
              <p className="text-base font-display font-bold text-foreground mt-3">{t('merchant.scan.perkApplied')}</p>
            </div>
          ) : verdict.ok ? (
            <>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-full bg-emerald-500/15 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-display font-bold text-foreground truncate">{verdict.member_name}</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <span>{(verdict.badge_icons || []).join(' ')}</span>
                    <span className="uppercase tracking-wider">{verdict.tier}</span>
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-coral-light text-accent text-center py-4 mb-4">
                <p className="text-xs font-mono-data uppercase tracking-wider opacity-70">{t('merchant.scan.apply')}</p>
                <p className="text-2xl font-display font-bold mt-0.5">{localizeValue(verdict.value_desc) ?? verdict.value_desc}</p>
              </div>

              <div className="mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground shrink-0">{t('merchant.scan.bill')}</span>
                  <input
                    type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => setAmount(e.target.value)}
                    placeholder={t('merchant.common.billPlaceholder')} autoFocus={(verdict.value_desc || '').includes('%')}
                    className="flex-1 h-11 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                </div>
                {(verdict.value_desc || '').includes('%') && !amount && (
                  <p className="text-xs text-muted-foreground mt-1.5">{t('merchant.scan.logSaved')}</p>
                )}
              </div>

              <div className="flex gap-2">
                <button onClick={rescan} className="flex-1 h-12 rounded-xl border border-border text-foreground font-semibold text-sm">
                  {t('merchant.common.cancel')}
                </button>
                <button
                  onClick={confirm} disabled={phase === 'confirming'}
                  className="flex-[2] h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {phase === 'confirming' ? <Loader2 className="w-4 h-4 animate-spin" /> : t('merchant.scan.confirmApply')}
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center py-2 text-center">
              <XCircle className="w-11 h-11 text-destructive" />
              <p className="text-base font-display font-bold text-foreground mt-3">{t('merchant.scan.cantApply')}</p>
              <p className="text-sm text-muted-foreground mt-1 max-w-[280px]">
                {reasonText(t, verdict.reason) || t('merchant.scan.somethingWrong')}
              </p>
              <button onClick={rescan} className="mt-5 px-6 h-11 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm">
                {t('merchant.scan.scanAgain')}
              </button>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
};

export default MerchantScan;
