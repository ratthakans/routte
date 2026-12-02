// /pass/w/:token — the wallet. Opened from the magic link in the buyer's email; no account.
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Clock, Headphones, ImageDown, MapPin, Navigation, Send } from 'lucide-react';
import PageMeta from '@/components/seo/PageMeta';
import { addGuestbookNote, fetchWallet, mapsUrl, thb, type PassStop, type PassWallet as Wallet } from '@/lib/pass';
import { PassHeader, PassLoading, PassNotFound } from './PassChrome';
import { useLang } from './useLang';
import RedeemScreen from './RedeemScreen';
import RecapCard from './RecapCard';

const GuestbookBox = ({ token, stop, initial }: { token: string; stop: PassStop; initial: string }) => {
  const { t } = useTranslation();
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(!!initial);
  const [editing, setEditing] = useState(!initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const send = async () => {
    setBusy(true); setFailed(false);
    const r = await addGuestbookNote(token, stop.id, text);
    setBusy(false);
    if (r.ok) { setSaved(true); setEditing(false); } else setFailed(true);
  };
  return (
    <div className="mt-4 rounded-2xl border border-border p-4">
      <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.18em] text-accent">{t('pass.wallet.guestbook')}</p>
      {editing ? (
        <>
          <p className="mt-1 text-[12px] text-muted-foreground">{t('pass.wallet.guestbookHint')}</p>
          <label className="sr-only" htmlFor={`note-${stop.id}`}>{t('pass.wallet.guestbook')}</label>
          <textarea id={`note-${stop.id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={280} rows={3} placeholder={t('pass.wallet.notePlaceholder')}
            className="mt-2 w-full px-3 py-2.5 rounded-xl border border-border surface-2 text-sm outline-none focus:border-accent resize-none" />
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono-data text-muted-foreground tabular-nums">{text.length}/280</span>
            <button onClick={send} disabled={busy || !text.trim()} className="h-10 px-4 rounded-xl bg-gradient-accent text-accent-foreground text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50">
              <Send className="w-3.5 h-3.5" /> {t('pass.wallet.noteSend')}
            </button>
          </div>
          {failed && <p role="alert" className="mt-2 text-[12px] text-destructive">{t('pass.wallet.noteFailed')}</p>}
        </>
      ) : (
        <>
          <p className="mt-2 text-sm italic text-foreground/90">“{text}”</p>
          <p className="mt-1 text-[12px] text-accent">{saved && t('pass.wallet.noteSaved')}</p>
          <button onClick={() => setEditing(true)} className="mt-1 text-[12px] font-bold text-muted-foreground underline">{t('pass.wallet.noteEdit')}</button>
        </>
      )}
    </div>
  );
};

const PassWallet = () => {
  const { t } = useTranslation();
  const lang = useLang();
  const { token = '' } = useParams<{ token: string }>();
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const [redeeming, setRedeeming] = useState<PassStop | null>(null);
  const [recap, setRecap] = useState(false);

  const load = useCallback(() => fetchWallet(token, lang).then((w) => {
    if (w) { setWallet(w); setState('ready'); } else setState('missing');
  }), [token, lang]);
  useEffect(() => { load(); }, [load]);

  if (state === 'loading') return <PassLoading />;
  if (state === 'missing' || !wallet) return <PassNotFound />;

  const { route } = wallet;
  const total = route.stops.length;
  const done = route.stops.filter((s) => s.redeemedAt).length;
  const allDone = done === total;
  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(lang === 'th' ? 'th-TH' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  const noteFor = (id: string) => wallet.notes.find((n) => n.stopId === id)?.body ?? '';

  return (
    <div className="min-h-dvh bg-background text-foreground pb-16">
      <PageMeta path={`/pass/w/${token}`} title={t('pass.meta.walletTitle')} description={t('pass.meta.salesDesc')} noindex />
      <PassHeader />
      <main className="max-w-xl mx-auto px-5 pt-8">
        <p className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('pass.wallet.title')} · {route.area}</p>
        <h1 className="mt-2 text-3xl font-display font-bold leading-tight text-balance">{route.title}</h1>
        {wallet.buyerName && <p className="mt-2 text-sm text-muted-foreground">{t('pass.wallet.hello', { name: wallet.buyerName })}{wallet.validFrom ? ` · ${t('pass.wallet.validFrom', { date: wallet.validFrom })}` : ''}</p>}

        <div className="mt-5 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-display font-bold">{t('pass.wallet.progress', { done, total })}</span>
            <span className="font-mono-data text-muted-foreground tabular-nums">{thb(route.stops.filter((s) => s.redeemedAt).reduce((a, s) => a + s.storeValue, 0))} / {thb(route.storeValue)}</span>
          </div>
          <div className="mt-3 flex gap-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            {route.stops.map((s) => <span key={s.id} className={`h-1.5 flex-1 rounded-full ${s.redeemedAt ? 'bg-gradient-accent' : 'bg-border'}`} />)}
          </div>
        </div>

        <ol className="mt-6 space-y-4">
          {route.stops.map((s) => (
            <li key={s.id} className={`rounded-3xl border p-5 ${s.redeemedAt ? 'border-accent/40 bg-accent/5' : 'border-border surface-2'}`}>
              <div className="flex items-center justify-between gap-3 text-[11px] font-mono-data uppercase tracking-[0.16em]">
                <span className="text-accent inline-flex items-center gap-1.5"><Clock className="w-3 h-3" /> {t('pass.wallet.stopN', { n: s.position })} · {s.timeSlot}</span>
                {s.redeemedAt && <span className="inline-flex items-center gap-1 text-accent"><Check className="w-3 h-3" /> {t('pass.wallet.redeemedBadge')}</span>}
              </div>
              <h2 className="mt-2 text-xl font-display font-bold leading-snug">{s.title}</h2>
              <p className="mt-1 text-[13px] text-muted-foreground inline-flex items-center gap-1.5"><MapPin className="w-3 h-3 text-accent shrink-0" /> {s.placeName}</p>

              <div className="mt-3 border-l-2 border-accent/60 pl-3">
                <p className="text-[9px] font-mono-data font-bold uppercase tracking-[0.18em] text-accent">{t('pass.wallet.menu')}</p>
                <p className="text-sm">{s.menu} <span className="text-muted-foreground tabular-nums">· {t('pass.wallet.value', { value: thb(s.storeValue) })}</span></p>
              </div>

              <div className="mt-4">
                <p className="text-[9px] font-mono-data font-bold uppercase tracking-[0.18em] text-muted-foreground">{t('pass.wallet.story')}</p>
                <p className="mt-1 text-sm text-foreground/85 leading-relaxed">{s.story}</p>
                {s.audioUrl && (
                  <div className="mt-2">
                    <p className="text-[12px] text-muted-foreground inline-flex items-center gap-1.5 mb-1"><Headphones className="w-3.5 h-3.5 text-accent" /> {t('pass.wallet.listen')}</p>
                    <audio controls preload="none" src={s.audioUrl} className="w-full h-10" />
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <a href={mapsUrl(s, route.city)} target="_blank" rel="noreferrer"
                  className="h-12 rounded-2xl border border-border surface-2 text-sm font-bold inline-flex items-center justify-center gap-2"><Navigation className="w-4 h-4 text-accent" /> {t('pass.wallet.directions')}</a>
                {s.redeemedAt ? (
                  <div className="h-12 rounded-2xl border border-accent/40 bg-accent/10 text-accent text-[13px] font-bold inline-flex items-center justify-center gap-1.5 text-center px-2"><Check className="w-4 h-4" /> {t('pass.wallet.redeemed', { time: fmtTime(s.redeemedAt) })}</div>
                ) : (
                  <button onClick={() => setRedeeming(s)} className="h-12 rounded-2xl bg-gradient-accent text-accent-foreground text-sm font-bold">{t('pass.wallet.redeem')}</button>
                )}
              </div>

              {s.redeemedAt && <GuestbookBox token={token} stop={s} initial={noteFor(s.id)} />}
            </li>
          ))}
        </ol>

        {done > 0 && (
          <button onClick={() => setRecap(true)} className="mt-6 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold inline-flex items-center justify-center gap-2 glow-accent">
            <ImageDown className="w-4 h-4" /> {allDone ? t('pass.wallet.recapDone') : t('pass.wallet.recapPartial')}
          </button>
        )}
        <p className="mt-8 text-center text-[12px] text-muted-foreground">{t('pass.wallet.help')}</p>
      </main>

      {redeeming && (
        <RedeemScreen token={token} stop={redeeming} onClose={() => setRedeeming(null)} onDone={() => { setRedeeming(null); load(); }} />
      )}
      {recap && <RecapCard route={route} onClose={() => setRecap(false)} />}
    </div>
  );
};

export default PassWallet;
