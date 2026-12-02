import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import MerchantNav from './MerchantNav';
import LoadError from './LoadError';
import { useMyVenue } from './useMyVenue';
import { useOnResume } from './useOnResume';
import { formatBaht, formatDay, formatRange, formatTime } from './money';
import {
  getPassHistory, getPassPayouts, getVenueStops, isPassMock,
  type PassRedemption, type PayoutPeriod, type PassStop,
} from './passData';

type Tab = 'history' | 'statement';
type StopLabels = Awaited<ReturnType<typeof getVenueStops>>;

const ymd = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Route Pass — history with a date range, and the bi-weekly payout statement.
 *  (Today lives on Home.) */
const MerchantPass = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const th = i18n.language.startsWith('th');
  const { venue, loading: venueLoading, error: venueError, retry } = useMyVenue();
  const [tab, setTab] = useState<Tab>('history');
  const [from, setFrom] = useState(() => ymd(new Date(Date.now() - 14 * 864e5)));
  const [to, setTo] = useState(() => ymd(new Date()));
  const [history, setHistory] = useState<PassRedemption[] | null>(null);
  const [labels, setLabels] = useState<StopLabels>({});
  const [payouts, setPayouts] = useState<PayoutPeriod[] | null>(null);
  const [failed, setFailed] = useState(false);
  const poiId = venue?.id;

  const loadHistory = useCallback(async () => {
    if (!poiId) return;
    setFailed(false);
    try {
      const [rows, l] = await Promise.all([getPassHistory(poiId, from, to), getVenueStops(poiId)]);
      setHistory(rows); setLabels(l);
    } catch { setFailed(true); setHistory((h) => h ?? []); }
  }, [poiId, from, to]);

  const loadPayouts = useCallback(async () => {
    if (!poiId) return;
    setFailed(false);
    try { setPayouts(await getPassPayouts(poiId)); }
    catch { setFailed(true); setPayouts((p) => p ?? []); }
  }, [poiId]);

  const reload = useCallback(() => (tab === 'history' ? loadHistory() : loadPayouts()), [tab, loadHistory, loadPayouts]);
  useEffect(() => { setHistory(null); setPayouts(null); void reload(); }, [reload]);
  useOnResume(() => { void reload(); });

  if (venueError) {
    return <div className="min-h-screen bg-background safe-area-top flex items-center justify-center"><LoadError onRetry={retry} /></div>;
  }
  if (venueLoading || !venue) {
    return <div className="min-h-screen bg-background safe-area-top flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;
  }

  const menuOf = (id: string) => { const s: Partial<PassStop> | undefined = labels[id]; return s ? (th ? s.menu_th : s.menu_en) : t('merchant.pass.redeemed'); };
  const statusLabel = (p: PayoutPeriod) =>
    p.status === 'paid' ? t('merchant.pass.paid', { date: p.paidAt ? formatDay(p.paidAt) : '' })
    : p.status === 'locked' ? t('merchant.pass.approved')
    : t('merchant.pass.preparing');
  const loading = tab === 'history' ? history === null : payouts === null;

  return (
    <div className="min-h-screen bg-background safe-area-top pb-[calc(7rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[480px] mx-auto px-5">
        <header className="pt-5 flex items-center gap-3">
          <button onClick={() => navigate('/')} aria-label={t('merchant.common.back')} className="w-12 h-12 -ml-2 rounded-full flex items-center justify-center">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-lg font-display font-bold text-foreground leading-tight">{t('merchant.pass.title')}</h1>
            <p className="text-sm text-muted-foreground truncate">{venue.name}</p>
          </div>
        </header>

        {isPassMock() && <p className="mt-3 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">{t('merchant.pass.mockBanner')}</p>}

        <div className="mt-4 grid grid-cols-2 gap-1 p-1 rounded-full border border-border">
          {(['history', 'statement'] as const).map((k) => (
            <button key={k} onClick={() => setTab(k)}
              className={`min-h-12 rounded-full text-sm font-bold ${tab === k ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
              {t(`merchant.pass.tab.${k}`)}
            </button>
          ))}
        </div>

        {failed && <div className="mt-4"><LoadError compact onRetry={() => { void reload(); }} message={t('merchant.pass.loadError')} /></div>}

        {tab === 'history' && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {([['from', from, setFrom], ['to', to, setTo]] as const).map(([k, v, set]) => (
                <label key={k} className="space-y-1">
                  <span className="text-xs font-mono-data uppercase tracking-wider text-muted-foreground">{t(`merchant.pass.${k}`)}</span>
                  <input type="date" value={v} max={k === 'from' ? to : undefined} min={k === 'to' ? from : undefined}
                    onChange={(e) => e.target.value && set(e.target.value)}
                    className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground" />
                </label>
              ))}
            </div>
            {loading ? <div className="mt-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
              : history && history.length === 0 && !failed ? <p className="mt-10 text-center text-base text-muted-foreground">{t('merchant.pass.emptyHistory')}</p>
              : history && history.length > 0 && (
                <>
                  <p className="mt-4 text-sm text-muted-foreground">
                    {t('merchant.pass.historySummary', {
                      count: history.filter((r) => r.status !== 'voided').length,
                      amount: formatBaht(history.filter((r) => r.status !== 'voided').reduce((n, r) => n + r.merchant_budget_satang, 0)),
                    })}
                  </p>
                  <div className="mt-2 space-y-2">
                    {history.map((r) => (
                      <div key={r.id} className="rounded-2xl border border-border surface-2 p-3.5 flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className={`text-base font-bold truncate ${r.status === 'voided' ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{menuOf(r.stop_id)}</p>
                          <p className="text-sm text-muted-foreground">
                            {formatBaht(r.merchant_budget_satang)}{r.status === 'voided' ? ` · ${t('merchant.pass.voided')}` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-mono-data text-foreground">{formatDay(r.redeemed_at)}</p>
                          <p className="text-sm text-muted-foreground tabular-nums">{formatTime(r.redeemed_at)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
          </>
        )}

        {tab === 'statement' && (
          loading ? <div className="mt-10 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
          : payouts && payouts.length === 0 && !failed ? <p className="mt-10 text-center text-base text-muted-foreground">{t('merchant.pass.emptyPayouts')}</p>
          : payouts && payouts.length > 0 && (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-muted-foreground">{t('merchant.pass.payoutHint')}</p>
              {payouts.map((p) => (
                <section key={p.runId} className="rounded-2xl border border-border surface-2 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-foreground">
                      {p.periodStart && p.periodEnd ? formatRange(p.periodStart, p.periodEnd) : t('merchant.pass.payoutRun')}
                    </h2>
                    <span className={`text-xs font-bold uppercase tracking-wider shrink-0 ${p.status === 'paid' ? 'text-emerald-400' : 'text-amber-400'}`}>{statusLabel(p)}</span>
                  </div>
                  <dl className="mt-3 space-y-2 text-base">
                    <div className="flex justify-between"><dt className="text-muted-foreground">{t('merchant.pass.redemptions', { count: p.lines.length })}</dt><dd className="tabular-nums">{formatBaht(p.grossSatang)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted-foreground">{t('merchant.pass.wht')}</dt><dd className="tabular-nums">−{formatBaht(p.whtSatang)}</dd></div>
                    {p.vatSatang > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">{t('merchant.pass.vat')}</dt><dd className="tabular-nums">{formatBaht(p.vatSatang)}</dd></div>}
                    <div className="flex justify-between border-t border-border/60 pt-2 font-bold"><dt>{t('merchant.pass.net')}</dt><dd className="tabular-nums text-accent">{formatBaht(p.netSatang)}</dd></div>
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
