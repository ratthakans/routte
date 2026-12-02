import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Loader2, CloudOff, CheckCircle2, Clock, UtensilsCrossed } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import MerchantNav from './MerchantNav';
import { useMyVenue } from './useMyVenue';
import {
  getPassToday, getPassHistory, getPassPayouts, subscribePassRedemptions, simulatePassArrival, isPassMock,
  type PassStopRow, type PayoutPeriod,
} from './passData';

type Tab = 'today' | 'history' | 'payouts';
const baht = (n: number) => `฿${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const ymd = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Route Pass — the venue's view of the guest's one-time redeem screen: who is
 *  expected, each redemption as it lands, what to serve, history and payouts. */
const MerchantPass = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const th = i18n.language.startsWith('th');
  const { venue, loading: venueLoading, error: venueError, retry } = useMyVenue();
  const [tab, setTab] = useState<Tab>('today');
  const [today, setToday] = useState<PassStopRow[]>([]);
  const [fresh, setFresh] = useState<string | null>(null); // order id that just arrived
  const [from, setFrom] = useState(() => ymd(new Date(Date.now() - 14 * 864e5)));
  const [to, setTo] = useState(() => ymd(new Date()));
  const [history, setHistory] = useState<PassStopRow[] | null>(null);
  const [payouts, setPayouts] = useState<PayoutPeriod[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [loadingToday, setLoadingToday] = useState(true);
  const knownRedeemed = useRef<Set<string>>(new Set());
  const poiId = venue?.id;

  const loadToday = useCallback(async (announce: boolean) => {
    if (!poiId) return;
    try {
      const rows = await getPassToday(poiId);
      if (announce) {
        const arrived = rows.find((r) => r.redeemed_at && !knownRedeemed.current.has(r.order_id));
        if (arrived) {
          setFresh(arrived.order_id);
          toast.success(t('merchant.pass.arrived', { name: arrived.guest_name || t('merchant.pass.guest') }));
          setTimeout(() => setFresh(null), 6000);
        }
      }
      knownRedeemed.current = new Set(rows.filter((r) => r.redeemed_at).map((r) => r.order_id));
      setToday(rows); setFailed(false);
    } catch { setFailed(true); }
    setLoadingToday(false);
  }, [poiId, t]);

  // Today: initial load + live updates.
  useEffect(() => {
    if (!poiId) return;
    loadToday(false);
    const off = subscribePassRedemptions(poiId, () => loadToday(true));
    return off;
  }, [poiId, loadToday]);

  useEffect(() => {
    if (!poiId || tab !== 'history') return;
    setHistory(null);
    getPassHistory(poiId, from, to).then(setHistory).catch(() => { setHistory([]); toast.error(t('merchant.pass.loadError')); });
  }, [poiId, tab, from, to, t]);

  useEffect(() => {
    if (!poiId || tab !== 'payouts') return;
    setPayouts(null);
    getPassPayouts(poiId).then(setPayouts).catch(() => { setPayouts([]); toast.error(t('merchant.pass.loadError')); });
  }, [poiId, tab, t]);

  if (venueError || failed) {
    return (
      <div className="min-h-screen bg-background safe-area-top flex flex-col items-center justify-center px-8 text-center">
        <CloudOff className="w-10 h-10 text-muted-foreground" />
        <p className="text-sm text-muted-foreground mt-3 max-w-xs">{t('merchant.pass.loadError')}</p>
        <button onClick={() => { setFailed(false); retry(); loadToday(false); }} className="mt-5 px-6 h-11 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm">
          {t('merchant.pass.retry')}
        </button>
      </div>
    );
  }
  if (venueLoading || !venue) {
    return <div className="min-h-screen bg-background safe-area-top flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  const pick = (r: PassStopRow, k: 'menu' | 'route_title') => (th ? r[`${k}_th` as const] : r[`${k}_en` as const]);
  const arrived = today.filter((r) => r.redeemed_at);
  const expected = today.filter((r) => !r.redeemed_at);
  // The set menu is the same for everyone at one stop; show each distinct one big.
  const menus = [...new Set(today.map((r) => pick(r, 'menu')))];

  const Card = ({ r, done }: { r: PassStopRow; done: boolean }) => (
    <div className={`rounded-2xl border p-3.5 flex items-center gap-3 transition-colors ${fresh === r.order_id ? 'border-accent bg-accent/10' : 'border-border surface-2'}`}>
      {done ? <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" /> : <Clock className="w-5 h-5 text-muted-foreground shrink-0" />}
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-bold text-foreground truncate">{r.guest_name || t('merchant.pass.guest')}</p>
        <p className="text-[11px] text-muted-foreground truncate">{pick(r, 'route_title')}</p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-[13px] font-mono-data text-foreground">{done && r.redeemed_at ? timeOf(r.redeemed_at) : r.time_slot || '—'}</p>
        <p className="text-[10px] text-muted-foreground">{done ? t('merchant.pass.redeemed') : t('merchant.pass.expected')}</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background safe-area-top pb-28">
      <div className="w-full max-w-[480px] mx-auto px-5">
        <header className="pt-5 flex items-center gap-3">
          <button onClick={() => navigate('/')} aria-label={t('merchant.common.close')} className="w-9 h-9 rounded-full border border-border flex items-center justify-center">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-display font-bold text-foreground leading-tight">{t('merchant.pass.title')}</h1>
            <p className="text-[11px] text-muted-foreground truncate">{venue.name}</p>
          </div>
        </header>

        {isPassMock() && (
          <p className="mt-3 text-[11px] text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
            {t('merchant.pass.mockBanner')}
            {tab === 'today' && (
              <button onClick={simulatePassArrival} className="ml-2 underline font-semibold">{t('merchant.pass.simulate')}</button>
            )}
          </p>
        )}

        <div className="mt-4 grid grid-cols-3 gap-1 p-1 rounded-full border border-border">
          {(['today', 'history', 'payouts'] as const).map((k) => (
            <button key={k} onClick={() => setTab(k)}
              className={`h-8 rounded-full text-[12px] font-bold ${tab === k ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
              {t(`merchant.pass.tab.${k}`)}
            </button>
          ))}
        </div>

        {tab === 'today' && (
          loadingToday ? <div className="mt-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div> :
          today.length === 0 ? <p className="mt-10 text-center text-sm text-muted-foreground">{t('merchant.pass.emptyToday')}</p> : (
            <>
              <section className="mt-4 rounded-2xl border border-accent/40 bg-accent/5 p-4">
                <p className="flex items-center gap-1.5 text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-accent">
                  <UtensilsCrossed className="w-3.5 h-3.5" /> {t('merchant.pass.serve')}
                </p>
                {menus.map((m) => <p key={m} className="mt-2 text-2xl font-display font-bold text-foreground leading-snug">{m}</p>)}
              </section>
              <p className="mt-4 text-[10px] font-mono-data uppercase tracking-[0.24em] text-muted-foreground">
                {t('merchant.pass.arrivedCount', { done: arrived.length, total: today.length })}
              </p>
              <div className="mt-2 space-y-2">
                {[...arrived].sort((a, b) => (b.redeemed_at! > a.redeemed_at! ? 1 : -1)).map((r) => <Card key={r.order_id + r.stop_id} r={r} done />)}
                {expected.map((r) => <Card key={r.order_id + r.stop_id} r={r} done={false} />)}
              </div>
              <p className="mt-4 text-[11px] text-muted-foreground text-center">{t('merchant.pass.proofHint')}</p>
            </>
          )
        )}

        {tab === 'history' && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {([['from', from, setFrom], ['to', to, setTo]] as const).map(([k, v, set]) => (
                <label key={k} className="space-y-1">
                  <span className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">{t(`merchant.pass.${k}`)}</span>
                  <input type="date" value={v} max={k === 'from' ? to : undefined} min={k === 'to' ? from : undefined}
                    onChange={(e) => e.target.value && set(e.target.value)}
                    className="w-full h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground" />
                </label>
              ))}
            </div>
            {history === null ? <div className="mt-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div> :
              history.length === 0 ? <p className="mt-10 text-center text-sm text-muted-foreground">{t('merchant.pass.emptyHistory')}</p> : (
                <>
                  <p className="mt-4 text-[12px] text-muted-foreground">
                    {t('merchant.pass.historySummary', { count: history.length, amount: baht(history.reduce((s, r) => s + r.merchant_budget_thb, 0)) })}
                  </p>
                  <div className="mt-2 space-y-2">
                    {history.map((r) => (
                      <div key={r.order_id + r.stop_id} className="rounded-2xl border border-border surface-2 p-3.5 flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-bold text-foreground truncate">{r.guest_name || t('merchant.pass.guest')}</p>
                          <p className="text-[11px] text-muted-foreground truncate">{pick(r, 'menu')}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[12px] font-mono-data text-foreground">{r.redeemed_at ? new Date(r.redeemed_at).toLocaleDateString() : '—'}</p>
                          <p className="text-[10px] text-muted-foreground">{r.redeemed_at ? timeOf(r.redeemed_at) : ''} · {baht(r.merchant_budget_thb)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
          </>
        )}

        {tab === 'payouts' && (
          payouts === null ? <div className="mt-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div> :
          payouts.length === 0 ? <p className="mt-10 text-center text-sm text-muted-foreground">{t('merchant.pass.emptyPayouts')}</p> : (
            <div className="mt-4 space-y-3">
              <p className="text-[11px] text-muted-foreground">{t('merchant.pass.payoutHint')}</p>
              {payouts.map((p) => (
                <section key={p.period} className="rounded-2xl border border-border surface-2 p-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[13px] font-bold text-foreground">{t('merchant.pass.period', { date: new Date(p.period).toLocaleDateString() })}</h2>
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${p.paid ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {p.paid ? t('merchant.pass.paid') : t('merchant.pass.pending')}
                    </span>
                  </div>
                  <dl className="mt-3 space-y-1.5 text-[13px]">
                    <div className="flex justify-between"><dt className="text-muted-foreground">{t('merchant.pass.redemptions', { count: p.lines.length })}</dt><dd className="tabular-nums">{baht(p.gross)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted-foreground">{t('merchant.pass.wht')}</dt><dd className="tabular-nums">−{baht(p.wht)}</dd></div>
                    <div className="flex justify-between border-t border-border/60 pt-1.5 font-bold"><dt>{t('merchant.pass.net')}</dt><dd className="tabular-nums text-accent">{baht(p.net)}</dd></div>
                  </dl>
                </section>
              ))}
            </div>
          )
        )}
      </div>
      <MerchantNav />
    </div>
  );
};

export default MerchantPass;
