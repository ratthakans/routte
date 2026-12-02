import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Users, Minus, Plus, PauseCircle, PlayCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { getRoutteCapacity, setRoutteCapacity, type RoutteCapacity } from '@/lib/merchant';
import { haptic } from '@/lib/haptic';
import { openExternal } from '@/lib/openExternal';
import { errorText } from './errors';

const STEP = 5;

/**
 * "How many Routte guests today?" — the venue decides, for free. Once today's
 * number is reached (or the venue pauses), Routte sends people to other places
 * and the venue gets its room back. Nobody can pay to get around it, which is
 * what keeps guests spread across the city rather than sold.
 */
const CapacityCard = ({ poiId }: { poiId: string }) => {
  const { t } = useTranslation();
  const [c, setC] = useState<RoutteCapacity | null>(null);
  const [draft, setDraft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => getRoutteCapacity(poiId).then((x) => { setC(x); setDraft(x?.cap ?? null); }).catch(() => {});
  useEffect(() => { void load(); }, [poiId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!c) return null;

  const save = async (cap: number | null, pause: boolean) => {
    setBusy(true);
    try {
      await setRoutteCapacity(poiId, cap, pause);
      haptic('light');
      toast.success(pause ? t('merchant.capacity.pausedToast') : cap == null ? t('merchant.capacity.noCapToast') : t('merchant.capacity.savedToast', { n: cap }));
      await load();
    } catch (e) {
      toast.error(errorText(t, e));
    } finally {
      setBusy(false);
    }
  };

  const status = c.paused
    ? t('merchant.capacity.statusPaused')
    : c.full
      ? t('merchant.capacity.statusFull')
      : c.cap == null
        ? t('merchant.capacity.statusOpen', { n: c.today })
        : t('merchant.capacity.statusCount', { n: c.today, cap: c.cap });
  const changed = draft !== c.cap;

  return (
    <section className="mt-3 rounded-2xl border border-border surface-2 p-4">
      <div className="flex items-center gap-2">
        <Users className={`w-4 h-4 ${c.paused || c.full ? 'text-amber-500' : 'text-accent'}`} />
        <h2 className="text-[13px] font-display font-bold text-foreground flex-1">{t('merchant.capacity.title')}</h2>
        <span className={`text-xs font-bold ${c.paused || c.full ? 'text-amber-500' : 'text-muted-foreground'}`}>{status}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground leading-relaxed">{t('merchant.capacity.sub')}</p>

      <div className="mt-3 flex items-center gap-2">
        <button onClick={() => setDraft((d) => (d == null ? 20 : Math.max(0, d - STEP)))} disabled={busy}
          className="w-11 h-11 rounded-xl border border-border flex items-center justify-center" aria-label={t('merchant.capacity.less')}>
          <Minus className="w-4 h-4" />
        </button>
        <div className="flex-1 text-center">
          <p className="text-xl font-display font-bold tabular-nums text-foreground">{draft == null ? t('merchant.capacity.noCap') : draft}</p>
          <p className="text-xs text-muted-foreground">{t('merchant.capacity.perDay')}</p>
        </div>
        <button onClick={() => setDraft((d) => (d == null ? 20 : Math.min(500, d + STEP)))} disabled={busy}
          className="w-11 h-11 rounded-xl border border-border flex items-center justify-center" aria-label={t('merchant.capacity.more')}>
          <Plus className="w-4 h-4" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {changed ? (
          <button onClick={() => save(draft, c.paused)} disabled={busy}
            className="h-11 rounded-xl bg-gradient-accent text-accent-foreground text-[12px] font-bold flex items-center justify-center gap-1.5">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {t('merchant.capacity.save')}
          </button>
        ) : (
          <button onClick={() => { setDraft(null); save(null, c.paused); }} disabled={busy || c.cap == null}
            className="h-11 rounded-xl border border-border text-[12px] font-bold text-muted-foreground disabled:opacity-40">
            {t('merchant.capacity.removeCap')}
          </button>
        )}
        <button onClick={() => save(c.cap, !c.paused)} disabled={busy}
          className={`h-11 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 border ${c.paused ? 'border-accent text-accent' : 'border-amber-500/50 text-amber-500'}`}>
          {c.paused ? <PlayCircle className="w-4 h-4" /> : <PauseCircle className="w-4 h-4" />}
          {c.paused ? t('merchant.capacity.resume') : t('merchant.capacity.pauseToday')}
        </button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {t('merchant.capacity.fairNote')}{' '}
        <button onClick={() => void openExternal('https://routte.to/how-routte-chooses')} className="underline text-accent inline-flex items-center min-h-11">{t('howChooses.link')}</button>
      </p>
    </section>
  );
};

export default CapacityCard;
