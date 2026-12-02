import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Loader2, Ban, Clock, Music, Sparkles, Users, Leaf, X, Radio } from 'lucide-react';
import { getLiveUpdates, postLiveUpdate, clearLiveUpdate, type LiveKind, type LiveUpdate } from '@/lib/merchant';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import MerchantNav from './MerchantNav';
import { useMyVenue } from './useMyVenue';
import { errorText } from './errors';
import { useOnResume } from './useOnResume';
import LoadError from './LoadError';

const TILES: { kind: LiveKind; icon: typeof Ban; tone: string }[] = [
  { kind: 'special', icon: Sparkles, tone: 'text-accent' },
  { kind: 'live_music', icon: Music, tone: 'text-accent' },
  { kind: 'quiet', icon: Leaf, tone: 'text-emerald-500' },
  { kind: 'busy', icon: Users, tone: 'text-amber-500' },
  { kind: 'closing_early', icon: Clock, tone: 'text-amber-500' },
  { kind: 'sold_out', icon: Ban, tone: 'text-destructive' },
];

// A note is worth asking for only where it changes the decision ("which
// dish?", "which band?"). The rest are one tap, no typing.
const TAKES_NOTE: LiveKind[] = ['special', 'live_music', 'closing_early'];

const until = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/**
 * Update — what is true at the venue right now, in one tap. This is what makes
 * Routte live: the next Routte generated in the city reads it, and signals end
 * on their own so nothing stale is left telling travellers the band is playing.
 */
const MerchantUpdate = () => {
  const { t } = useTranslation();
  const { venue } = useMyVenue();
  const [live, setLive] = useState<LiveUpdate[] | null>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState<LiveKind | string | null>(null);
  const [noteFor, setNoteFor] = useState<LiveKind | null>(null);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    if (!venue) return;
    try {
      const rows = await getLiveUpdates(venue.id);
      if (rows === null) { setUnavailable(true); setLive([]); return; }
      setLive(rows);
      setLoadFailed(false);
    } catch {
      // Keep whatever is on screen; say it may be stale rather than "nothing live".
      setLoadFailed(true);
    }
  }, [venue]);

  useEffect(() => { load(); }, [load]);
  useOnResume(load);
  // Keep the "until" times honest while the screen stays open behind the counter.
  useEffect(() => {
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  const post = async (kind: LiveKind, withNote?: string) => {
    if (!venue) return;
    setBusy(kind);
    const res = await postLiveUpdate(venue.id, kind, undefined, withNote);
    setBusy(null);
    setNoteFor(null);
    setNote('');
    if (res.unavailable) { setUnavailable(true); return; }
    if (!res.ok) { toast.error(errorText(t, res.error, 'merchant.update.failed')); return; }
    haptic('success');
    track('live_update_posted', { kind });
    toast.success(t('merchant.update.posted', { what: t(`live.${kind}`) }));
    load();
  };

  const end = async (u: LiveUpdate) => {
    setBusy(u.id);
    const res = await clearLiveUpdate(u.id);
    setBusy(null);
    if (!res.ok) { toast.error(errorText(t, res.error, 'merchant.update.failed')); return; }
    haptic('light');
    load();
  };

  const activeOf = (kind: LiveKind) => (live || []).find((u) => u.kind === kind);

  return (
    <div className="min-h-screen bg-background safe-area-top pb-[calc(7rem+env(safe-area-inset-bottom))]">
      <div className="w-full max-w-[480px] mx-auto px-5">
        <header className="pt-5">
          <h1 className="text-lg font-display font-bold text-foreground">{t('merchant.nav.update')}</h1>
          <p className="text-xs font-mono-data uppercase tracking-[0.22em] text-accent">{venue?.name ?? '…'}</p>
        </header>
        <p className="mt-3 text-[13px] text-muted-foreground leading-snug">{t('merchant.update.intro')}</p>

        {loadFailed && <div className="mt-4"><LoadError compact message={t('merchant.update.loadFailed')} onRetry={load} /></div>}

        {unavailable && (
          <div className="mt-4 rounded-2xl border border-dashed border-border p-4 text-[12px] text-muted-foreground">
            {t('merchant.update.soon')}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          {TILES.map(({ kind, icon: Icon, tone }) => {
            const active = activeOf(kind);
            return (
              <div
                key={kind}
                className={`relative rounded-2xl border p-3.5 min-h-[112px] flex flex-col transition-colors ${
                  active ? 'border-accent bg-accent/10' : 'border-border surface-2'
                }`}
              >
                <button
                  disabled={!venue || unavailable || busy !== null}
                  onClick={() => (active ? undefined : TAKES_NOTE.includes(kind) ? setNoteFor(kind) : post(kind))}
                  className="flex-1 flex flex-col items-start text-left disabled:opacity-60"
                >
                  {busy === kind ? <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /> : <Icon className={`w-6 h-6 ${tone}`} />}
                  <span className="mt-2 text-sm font-display font-bold text-foreground">{t(`live.${kind}`)}</span>
                  {active ? (
                    <span className="mt-0.5 text-xs text-accent font-semibold inline-flex items-center gap-1">
                      <Radio className="w-3 h-3" /> {t('merchant.update.liveUntil', { time: until(active.expires_at) })}
                    </span>
                  ) : (
                    <span className="mt-0.5 text-xs text-muted-foreground">{t(`merchant.update.hint.${kind}`)}</span>
                  )}
                  {active?.note && <span className="mt-1 text-xs text-foreground/80 line-clamp-2">“{active.note}”</span>}
                </button>
                {active && (
                  <button
                    onClick={() => end(active)}
                    disabled={busy !== null}
                    aria-label={t('merchant.update.end')}
                    className="absolute top-1.5 right-1.5 min-h-11 px-3 rounded-full border border-border bg-background/80 text-xs font-bold text-muted-foreground inline-flex items-center gap-1"
                  >
                    {busy === active.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />} {t('merchant.update.end')}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-xs text-muted-foreground">{t('merchant.update.footnote')}</p>
      </div>

      {noteFor && (
        <div className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end justify-center" onClick={() => setNoteFor(null)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => { e.preventDefault(); post(noteFor, note); }}
            className="w-full max-w-[480px] bg-card rounded-t-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-3"
          >
            <div className="flex justify-center"><div className="w-10 h-1 rounded-full bg-border" /></div>
            <h2 className="text-base font-display font-bold text-foreground">{t(`live.${noteFor}`)}</h2>
            <input
              autoFocus
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={120}
              placeholder={t(`merchant.update.notePlaceholder.${noteFor}`)}
              className="w-full h-12 px-3 rounded-xl border border-border bg-background text-base focus:outline-none focus:ring-2 focus:ring-ring/30"
            />
            <button type="submit" disabled={busy !== null} className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm disabled:opacity-60">
              {busy ? '…' : t('merchant.update.postNow')}
            </button>
            <button type="button" onClick={() => post(noteFor)} className="w-full text-center text-[12px] text-muted-foreground underline underline-offset-2">
              {t('merchant.update.skipNote')}
            </button>
          </form>
        </div>
      )}
      <MerchantNav />
    </div>
  );
};

export default MerchantUpdate;
