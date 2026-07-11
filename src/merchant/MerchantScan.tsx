import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Loader2, CheckCircle2, XCircle, ScanLine } from 'lucide-react';
import { useQrScanner } from './useQrScanner';
import {
  parseToken, verifyRedemption, confirmRedemption, voidRedemption, requestCharge, awaitChargeResult, REASON_TEXT,
  type Verdict, type Venue,
} from '@/lib/merchant';

type Phase = 'scanning' | 'verifying' | 'verdict' | 'confirming' | 'done' | 'paydone' | 'awaiting';
type Mode = 'perk' | 'pay';

interface Props {
  venue: Venue;
  onClose: () => void;
  onRecorded: () => void;
}

const MerchantScan = ({ venue, onClose, onRecorded }: Props) => {
  const [phase, setPhase] = useState<Phase>('scanning');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState<string | null>(null);
  // Charge mode: bill the member's saved card instead of applying a perk.
  const [mode, setMode] = useState<Mode>('perk');
  const [payAmount, setPayAmount] = useState('');
  const [payResult, setPayResult] = useState<{ ok: boolean; amount?: number; member_name?: string; card_last4?: string; message?: string } | null>(null);

  // Refs so the (stable) scanner callback always sees the current values.
  const modeRef = useRef<Mode>('perk');
  modeRef.current = mode;
  const payAmountRef = useRef('');
  payAmountRef.current = payAmount;

  const handleResult = useCallback(async (raw: string) => {
    const token = parseToken(raw);
    if (!token) { setNote('Not a Routte passport code.'); setTimeout(() => setNote(null), 1500); start(); return; }

    if (modeRef.current === 'pay') {
      const amt = parseFloat(payAmountRef.current);
      if (!Number.isFinite(amt) || amt < 150) {
        setNote('Enter the bill amount first (min ฿150).'); setTimeout(() => setNote(null), 1800); start(); return;
      }
      setPhase('verifying');
      const req = await requestCharge(token, venue.id, amt);
      if (!req.ok || !req.charge_id) {
        setPayResult({ ok: false, message: req.message || 'Could not start the charge' });
        setPhase('paydone');
        return;
      }
      // Money doesn't move until the member approves on their phone.
      setPayResult({ ok: false, member_name: req.member_name, amount: amt, message: 'awaiting' });
      setPhase('awaiting');
      const result = await awaitChargeResult(req.charge_id);
      if (result.status === 'succeeded') {
        setPayResult({ ok: true, amount: amt, member_name: req.member_name });
      } else {
        const msg = result.status === 'declined' ? 'Member declined the charge'
          : result.status === 'timeout' ? 'Timed out waiting for the member'
          : (result.failure_reason || 'Card was declined');
        setPayResult({ ok: false, message: msg });
      }
      setPhase('paydone');
      return;
    }

    setPhase('verifying');
    const v = await verifyRedemption(token, venue.id);
    setVerdict(v);
    setPhase('verdict');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venue.id]);

  const { videoRef, canvasRef, start, stop, state, error } = useQrScanner(handleResult);

  useEffect(() => { start(); return () => stop(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A previewed-but-not-confirmed redemption ('verdict' phase) is 'verified' in
  // the DB — void it so it stops counting against the member's daily limit.
  const dropPending = () => {
    if (phase === 'verdict' && verdict?.ok && verdict.redemption_id) voidRedemption(verdict.redemption_id);
  };
  const rescan = () => { dropPending(); setVerdict(null); setAmount(''); setPhase('scanning'); start(); };
  const closeScan = () => { dropPending(); stop(); onClose(); };

  const confirm = async () => {
    if (!verdict?.redemption_id) return;
    setPhase('confirming');
    const amt = amount ? parseFloat(amount) : undefined;
    const res = await confirmRedemption(verdict.redemption_id, Number.isFinite(amt as number) ? amt : undefined);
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
          onClick={closeScan}
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
          className="absolute right-4 w-10 h-10 rounded-full bg-black/50 backdrop-blur flex items-center justify-center text-white"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }} className="absolute left-4 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur text-white text-[11px] font-mono-data flex items-center gap-1.5">
          <ScanLine className="w-3.5 h-3.5 text-accent" /> {venue.name}
        </div>

        {/* Perk / Charge mode toggle */}
        {phase === 'scanning' && (
          <div style={{ top: 'calc(env(safe-area-inset-top, 0px) + 4rem)' }} className="absolute left-0 right-0 flex justify-center">
            <div className="flex rounded-full bg-black/50 backdrop-blur p-1 gap-1">
              {(['perk', 'pay'] as const).map((m) => (
                <button key={m} onClick={() => { setMode(m); setNote(null); }}
                  className={`px-4 h-8 rounded-full text-[12px] font-bold transition-colors ${
                    mode === m ? 'bg-gradient-accent text-accent-foreground' : 'text-white/80'
                  }`}>
                  {m === 'perk' ? 'Perk' : 'Charge ฿'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Charge mode: bill amount first, then scan */}
        {phase === 'scanning' && mode === 'pay' && (
          <div className="absolute bottom-8 left-6 right-6">
            <div className="rounded-2xl bg-black/60 backdrop-blur p-4">
              <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-white/70 mb-2">Bill amount</p>
              <div className="flex items-center gap-2">
                <span className="text-white text-xl font-display font-bold">฿</span>
                <input
                  type="number" inputMode="decimal" value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="0"
                  className="flex-1 h-12 rounded-xl bg-white/10 border border-white/20 px-3 text-xl font-display font-bold text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-accent/60"
                />
              </div>
              <p className="text-[11px] text-white/60 mt-2">
                {parseFloat(payAmount) >= 150 ? 'Now scan the member\'s passport QR to charge.' : 'Enter the bill (min ฿150), then scan the member\'s passport.'}
              </p>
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
            <p className="text-white font-display font-bold text-lg mt-4">Waiting for {payResult?.member_name || 'the member'}</p>
            <p className="text-white/70 text-sm mt-1">They're confirming ฿{(payResult?.amount || 0).toLocaleString()} on their phone.</p>
          </div>
        )}
        {note && (
          <div className="absolute bottom-6 left-0 right-0 flex justify-center">
            <span className="px-3 py-1.5 rounded-full bg-black/70 text-white text-xs">{note}</span>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center px-8 text-center">
            <p className="text-white/90 text-sm">{error}</p>
          </div>
        )}
      </div>

      {/* Charge result sheet */}
      {phase === 'paydone' && payResult && (
        <motion.div
          initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          className="bg-card rounded-t-3xl p-6 pb-8 safe-area-bottom"
        >
          {payResult.ok ? (
            <div className="flex flex-col items-center py-2 text-center">
              <CheckCircle2 className="w-12 h-12 text-emerald-400" />
              <p className="text-3xl font-display font-bold text-foreground mt-3 tabular-nums">฿{(payResult.amount || 0).toLocaleString()}</p>
              <p className="text-sm text-muted-foreground mt-1">
                Charged to {payResult.member_name || 'member'}{payResult.card_last4 ? ` · Visa ····${payResult.card_last4}` : ''}
              </p>
              <p className="text-[11px] text-muted-foreground mt-2">In your Stripe balance now — pays out to your bank automatically.</p>
            </div>
          ) : (
            <div className="flex flex-col items-center py-2 text-center">
              <XCircle className="w-12 h-12 text-red-400" />
              <p className="text-base font-display font-bold text-foreground mt-3">Charge failed</p>
              <p className="text-sm text-muted-foreground mt-1">{payResult.message}</p>
            </div>
          )}
          <div className="flex gap-2 mt-5">
            <button onClick={() => { setPayResult(null); setPayAmount(''); setPhase('scanning'); start(); }}
              className="flex-1 h-12 rounded-xl border border-border text-foreground font-semibold text-sm">
              New charge
            </button>
            <button onClick={closeScan} className="flex-1 h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm">
              Done
            </button>
          </div>
        </motion.div>
      )}

      {/* Verdict sheet */}
      {(phase === 'verdict' || phase === 'confirming' || phase === 'done') && verdict && (
        <motion.div
          initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          className="bg-card rounded-t-3xl p-6 pb-8 safe-area-bottom"
        >
          {phase === 'done' ? (
            <div className="flex flex-col items-center py-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-400" />
              <p className="text-base font-display font-bold text-foreground mt-3">Perk applied</p>
            </div>
          ) : verdict.ok ? (
            <>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-full bg-emerald-500/15 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-base font-display font-bold text-foreground truncate">{verdict.member_name}</p>
                  <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                    <span>{(verdict.badge_icons || []).join(' ')}</span>
                    <span className="uppercase tracking-wider">{verdict.tier}</span>
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-coral-light text-accent text-center py-4 mb-4">
                <p className="text-[10px] font-mono-data uppercase tracking-wider opacity-70">Apply</p>
                <p className="text-2xl font-display font-bold mt-0.5">{verdict.value_desc}</p>
              </div>

              <div className="mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-muted-foreground shrink-0">Bill ฿</span>
                  <input
                    type="number" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 120" autoFocus={(verdict.value_desc || '').includes('%')}
                    className="flex-1 h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
                  />
                </div>
                {(verdict.value_desc || '').includes('%') && !amount && (
                  <p className="text-[10px] text-muted-foreground mt-1.5">Add the bill to log how much the member saved (optional).</p>
                )}
              </div>

              <div className="flex gap-2">
                <button onClick={rescan} className="flex-1 h-12 rounded-xl border border-border text-foreground font-semibold text-sm">
                  Cancel
                </button>
                <button
                  onClick={confirm} disabled={phase === 'confirming'}
                  className="flex-[2] h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {phase === 'confirming' ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Confirm & apply'}
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center py-2 text-center">
              <XCircle className="w-11 h-11 text-destructive" />
              <p className="text-base font-display font-bold text-foreground mt-3">Can't apply</p>
              <p className="text-sm text-muted-foreground mt-1 max-w-[280px]">
                {REASON_TEXT[verdict.reason || ''] || verdict.reason || 'Something went wrong.'}
              </p>
              <button onClick={rescan} className="mt-5 px-6 h-11 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm">
                Scan again
              </button>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
};

export default MerchantScan;
