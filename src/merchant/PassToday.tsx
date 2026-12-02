import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Loader2, CheckCircle2, UtensilsCrossed, ChevronRight, Radio } from 'lucide-react';
import { toast } from 'sonner';
import { haptic } from '@/lib/haptic';
import LoadError from './LoadError';
import { useOnResume } from './useOnResume';
import { formatBaht, formatTime } from './money';
import {
  getPassToday, subscribePassRedemptions, simulatePassArrival, isPassMock, type PassToday as PassTodayData, type PassStop,
} from './passData';

const POLL_MS = 60_000;

/**
 * Home's main job under the pass model: what to serve, and each redemption as
 * it lands. The guest's one-time screen is the proof — staff watch it, and the
 * same redemption arrives here, so nobody has to scan. The server sends no
 * guest names, only counts, times and amounts.
 */
const PassToday = ({ poiId, onOpenHistory }: { poiId: string; onOpenHistory: () => void }) => {
  const { t, i18n } = useTranslation();
  const th = i18n.language.startsWith('th');
  const [data, setData] = useState<PassTodayData | null>(null);
  const [failed, setFailed] = useState(false);
  const [live, setLive] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const known = useRef<Set<string> | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const d = await getPassToday(poiId);
      if (!alive.current) return;
      const ids = new Set(d.redeemed_today.map((r) => r.id));
      // The first load is not an "arrival"; only later new ids are.
      if (known.current) {
        const arrived = d.redeemed_today.find((r) => !known.current!.has(r.id));
        if (arrived) {
          setFresh(arrived.id);
          haptic('success');
          toast.success(t('merchant.pass.arrived'));
          setTimeout(() => alive.current && setFresh(null), 8000);
        }
      }
      known.current = ids;
      setData(d); setFailed(false);
    } catch { if (alive.current) setFailed(true); }
  }, [poiId, t]);

  useEffect(() => {
    alive.current = true; known.current = null; setData(null); setFailed(false);
    load();
    const off = subscribePassRedemptions(poiId, load, setLive);
    // Safety net: the realtime socket can drop without telling a sleeping phone.
    const poll = setInterval(load, POLL_MS);
    return () => { alive.current = false; off(); clearInterval(poll); };
  }, [poiId, load]);
  useOnResume(load);

  if (failed && !data) return <section className="mt-4"><LoadError compact message={t('merchant.pass.loadError')} onRetry={load} /></section>;
  if (!data) return <div className="mt-4 h-40 rounded-2xl border border-border surface-2 flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>;

  const pick = (s: Pick<PassStop, 'menu_th' | 'menu_en'>) => (th ? s.menu_th : s.menu_en);
  const title = (s: PassStop) => (th ? s.route_title_th : s.route_title_en);
  const byStop = new Map(data.stops.map((s) => [s.stop_id, s]));
  const todayBudget = data.redeemed_today.reduce((n, r) => n + r.merchant_budget_satang, 0);

  return (
    <section className="mt-4" aria-label={t('merchant.pass.title')}>
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">{t('merchant.pass.today')}</h2>
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${live ? 'text-emerald-400' : 'text-amber-400'}`}>
          <Radio className="w-3.5 h-3.5" /> {live ? t('merchant.pass.live') : t('merchant.pass.reconnecting')}
        </span>
      </div>

      {isPassMock() && (
        <p className="mt-2 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          {t('merchant.pass.mockBanner')}
          <button onClick={simulatePassArrival} className="ml-2 min-h-11 underline font-semibold">{t('merchant.pass.simulate')}</button>
        </p>
      )}

      {failed && <div className="mt-2"><LoadError compact message={t('merchant.pass.staleError')} onRetry={load} /></div>}

      {data.stops.length === 0 ? (
        <div className="mt-2 rounded-2xl border border-dashed border-border p-5 text-center">
          <p className="text-base text-muted-foreground">{t('merchant.pass.noStops')}</p>
        </div>
      ) : (
        <>
          {/* What to serve — big, one block per stop */}
          <div className="mt-2 space-y-2">
            {data.stops.map((s) => (
              <div key={s.stop_id} className="rounded-2xl border border-accent/40 bg-accent/5 p-4">
                <p className="flex items-center gap-1.5 text-xs font-mono-data font-bold uppercase tracking-[0.2em] text-accent">
                  <UtensilsCrossed className="w-3.5 h-3.5" /> {t('merchant.pass.serve')}{s.time_slot ? ` · ${s.time_slot}` : ''}
                </p>
                <p className="mt-2 text-2xl font-display font-bold text-foreground leading-snug">{pick(s)}</p>
                <p className="mt-1.5 text-sm text-muted-foreground">{title(s)} · {formatBaht(s.merchant_budget_satang)}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-2xl border border-border surface-2 p-3.5">
              <p className="text-3xl font-display font-bold tabular-nums text-foreground">{data.active_passes}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{t('merchant.pass.canArrive')}</p>
            </div>
            <div className="rounded-2xl border border-border surface-2 p-3.5">
              <p className="text-3xl font-display font-bold tabular-nums text-accent">{data.redeemed_today.length}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{t('merchant.pass.redeemedToday', { amount: formatBaht(todayBudget) })}</p>
            </div>
          </div>

          {/* Live feed */}
          <div className="mt-3 space-y-2" aria-live="polite">
            {data.redeemed_today.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border p-4 text-center text-base text-muted-foreground">{t('merchant.pass.waiting')}</p>
            ) : data.redeemed_today.map((r) => {
              const s = byStop.get(r.stop_id);
              return (
                <div key={r.id} className={`rounded-2xl border p-3.5 flex items-center gap-3 transition-colors ${fresh === r.id ? 'border-accent bg-accent/10' : 'border-border surface-2'}`}>
                  <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-bold text-foreground truncate">{s ? pick(s) : t('merchant.pass.redeemed')}</p>
                    <p className="text-sm text-muted-foreground">{formatBaht(r.merchant_budget_satang)}</p>
                  </div>
                  <p className="text-lg font-mono-data tabular-nums text-foreground shrink-0">{formatTime(r.redeemed_at)}</p>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-muted-foreground text-center">{t('merchant.pass.proofHint')}</p>
        </>
      )}

      <button onClick={onOpenHistory} className="mt-1 w-full min-h-12 inline-flex items-center justify-center gap-1 text-sm font-bold text-accent">
        {t('merchant.pass.historyAndStatement')} <ChevronRight className="w-4 h-4" />
      </button>
    </section>
  );
};

export default PassToday;
