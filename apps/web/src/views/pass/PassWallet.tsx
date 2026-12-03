'use client';
// /pass/w/:token — the wallet. Opened from the magic link in the buyer's email (or straight after
// Stripe, with ?paid=1); no account. Client-only and noindex.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Clock, ImageDown, Loader2, MapPin, Navigation, Send } from 'lucide-react';
import PageMeta from '@/components/seo/PageMeta';
import { addGuestbookNote, fetchWallet, trackGuestPass, isMock, passRef, thb, type PassErrorCode, type PassStop, type PassWallet as Wallet } from '@/lib/pass';
import { PassHeader, PassLoading, PassNotFound, PassOffline } from './PassChrome';
import { useLang } from './useLang';
import dynamic from 'next/dynamic';
import PaidWelcome from './PaidWelcome';
import OpenInApp from './OpenInApp';
import StopThumb from './StopThumb';
import OfflineBanner from '@/shared/components/OfflineBanner';
import { navigateTo } from '@/shared/lib/openMaps';
import { SUPPORT_EMAIL } from '@/web/operator';
import OperatorBlock from '@/web/OperatorBlock';

const GuestbookBox = ({ token, stop, initial }: { token: string; stop: PassStop; initial: string }) => {
  const { t } = useTranslation();
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(!!initial);
  const [editing, setEditing] = useState(!initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<PassErrorCode | null>(null);

  const send = async () => {
    setBusy(true); setErr(null);
    const r = await addGuestbookNote(token, stop.id, text);
    setBusy(false);
    if (r.ok) { setSaved(true); setEditing(false); } else setErr(r.code ?? 'unknown');
  };
  return (
    <div className="mt-4 rounded-2xl border border-border p-4">
      <p className="text-xs font-mono-data font-bold uppercase tracking-[0.18em] text-accent">{t('pass.wallet.guestbook')}</p>
      {editing ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">{t('pass.wallet.guestbookHint')}</p>
          <label className="sr-only" htmlFor={`note-${stop.id}`}>{t('pass.wallet.guestbook')}</label>
          <textarea id={`note-${stop.id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={280} rows={3} placeholder={t('pass.wallet.notePlaceholder')}
            className="mt-2 w-full px-3 py-2.5 rounded-xl border border-border surface-2 text-base outline-none focus:border-accent resize-none" />
          <div className="mt-2 flex items-center justify-between gap-3">
            <span className="text-xs font-mono-data text-muted-foreground tabular-nums">{text.length}/280</span>
            <button onClick={send} disabled={busy || !text.trim()} className="h-11 px-4 rounded-xl bg-gradient-accent text-accent-foreground text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50">
              <Send className="w-3.5 h-3.5" /> {t('pass.wallet.noteSend')}
            </button>
          </div>
          {err && <p role="alert" className="mt-2 text-sm text-red-300">{t(`pass.err.${err}`)}</p>}
        </>
      ) : (
        <>
          <p className="mt-2 text-sm italic text-foreground/90">“{text}”</p>
          <p className="mt-1 text-sm text-accent">{saved && t('pass.wallet.noteSaved')}</p>
          <button onClick={() => setEditing(true)} className="mt-1 h-11 text-sm font-bold text-muted-foreground underline">{t('pass.wallet.noteEdit')}</button>
        </>
      )}
    </div>
  );
};

// The redeem screen (shared countdown + QR lib) and the recap (canvas, share) load when they are opened, not with the wallet.
const RedeemScreen = dynamic(() => import('./RedeemScreen'), { ssr: false });
const RecapCard = dynamic(() => import('./RecapCard'), { ssr: false });

const POLL_MS = 3000;
const POLL_MAX = 20;

const PassWallet = () => {
  const { t } = useTranslation();
  const lang = useLang();
  // Every /pass/w/<token> is rewritten to one static shell (next.config), so the token is read from the address bar.
  const [token, setToken] = useState('');
  useEffect(() => { setToken(decodeURIComponent(window.location.pathname.split('/').filter(Boolean).pop() ?? '')); }, []);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'offline'>('loading');
  const [redeeming, setRedeeming] = useState<PassStop | null>(null);
  const [recap, setRecap] = useState(false);
  const [sample, setSample] = useState(false);
  useEffect(() => { setSample(isMock()); }, []);
  const [polls, setPolls] = useState(0);
  const justPaid = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('paid') === '1';

  const load = useCallback(async () => {
    if (!token) return;
    const r = await fetchWallet(token, lang);
    if (r.ok) { setWallet(r.data!); setState('ready'); } else setState((s) => ((r.code ?? 'unknown') === 'network' ? (s === 'ready' ? s : 'offline') : 'missing'));
  }, [token, lang]);
  useEffect(() => { load(); }, [load]);

  // Stripe sends the buyer back before the webhook has marked the order paid: keep asking for a minute.
  const pending = wallet?.order.status === 'pending';
  useEffect(() => {
    if (!pending || polls >= POLL_MAX) return;
    const id = window.setTimeout(() => { setPolls((n) => n + 1); load(); }, POLL_MS);
    return () => window.clearTimeout(id);
  }, [pending, polls, load]);

  // Once per page view: the wallet reloads after every redemption.
  const opened = useRef(false);
  useEffect(() => {
    if (!wallet || !token || opened.current) return;
    opened.current = true;
    trackGuestPass('pass_wallet_opened', { status: wallet.order.status, redeemed: wallet.route.stops.filter((s) => s.redeemedAt).length }, token);
  }, [wallet, token]);

  if (state === 'loading') return <PassLoading />;
  if (state === 'offline') return <PassOffline onRetry={() => { setState('loading'); load(); }} />;
  if (state === 'missing' || !wallet) return <PassNotFound lostLink />;

  const { route, order } = wallet;
  const total = route.stops.length;
  const done = route.stops.filter((s) => s.redeemedAt).length;
  const allDone = done === total;
  const usable = order.status === 'paid';
  const locale = lang === 'th' ? 'th-TH' : lang === 'zh' ? 'zh-CN' : 'en-GB';
  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  // What a share points at: the route's page with the buyer's partner ref, so a friend's purchase is attributed to the same hotel/creator.
  const ref = typeof window !== 'undefined' ? passRef() : null;
  const shareUrl = `https://routte.to/${lang}/pass/${route.slug}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`;
  const noteFor = (id: string) => wallet.notes.find((n) => n.stopId === id)?.body ?? '';

  return (
    <div className="min-h-dvh bg-background text-foreground pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <PageMeta path={`/pass/w/${token}`} title={t('pass.meta.walletTitle')} description={t('pass.meta.salesDesc')} noindex />
      <OfflineBanner />
      <PassHeader />
      <main className="max-w-xl mx-auto px-5 pt-8">
        <p className="text-xs font-mono-data uppercase tracking-[0.2em] text-accent">{t('pass.wallet.title')} · {route.area}</p>
        <h1 className="mt-2 text-3xl font-display font-bold leading-tight text-balance">{route.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {order.buyerName ? `${t('pass.wallet.hello', { name: order.buyerName })} · ` : ''}
          {order.expiresAt ? t('pass.wallet.validUntil', { date: fmtDate(order.expiresAt) }) : order.validFrom ? t('pass.wallet.validFrom', { date: fmtDate(order.validFrom) }) : ''}
        </p>

        {sample && <p role="note" className="mt-4 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-xs font-semibold">{t('pass.sampleNote')}</p>}
        {order.ref && <p className="mt-1 text-sm text-muted-foreground">{t('pass.wallet.ref')} <span className="font-mono-data font-bold text-foreground select-all">{order.ref}</span></p>}
        <OpenInApp token={token} />

        {pending && (
          <div role="status" className="mt-5 rounded-2xl border border-accent/40 bg-accent/10 p-4">
            <p className="font-display font-bold inline-flex items-center gap-2">{polls < POLL_MAX && <Loader2 className="w-4 h-4 animate-spin text-accent" />} {t('pass.wallet.pendingTitle')}</p>
            <p className="mt-1 text-sm text-muted-foreground">{polls < POLL_MAX ? t('pass.wallet.pendingBody') : t('pass.wallet.pendingLate')}</p>
          </div>
        )}
        {usable && justPaid && done === 0 && <PaidWelcome />}
        {!usable && !pending && (
          <div role="alert" className="mt-5 rounded-2xl border border-border p-4">
            <p className="font-display font-bold">{t(`pass.wallet.status.${order.status}`)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t('pass.wallet.statusHelp')}</p>
          </div>
        )}

        <div className="mt-5 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-display font-bold">{t('pass.wallet.progress', { done, total })}</span>
            <span className="font-mono-data text-muted-foreground tabular-nums">{thb(route.stops.filter((s) => s.redeemedAt).reduce((a, s) => a + s.storeValueSatang, 0))} / {thb(route.storeValueSatang)}</span>
          </div>
          <div className="mt-3 flex gap-1.5" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            {route.stops.map((s) => <span key={s.id} className={`h-1.5 flex-1 rounded-full ${s.redeemedAt ? 'bg-gradient-accent' : 'bg-border'}`} />)}
          </div>
        </div>

        <ol className="mt-6 space-y-4">
          {route.stops.map((s) => (
            <li key={s.id} className={`rounded-3xl border overflow-hidden ${s.redeemedAt ? 'border-accent/40 bg-accent/5' : 'border-border surface-2'}`}>
              <div className="p-5">
                <div className="flex gap-4">
                  <StopThumb src={s.photoUrl} position={s.position} />
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-3 text-xs font-mono-data uppercase tracking-[0.16em]">
                      <span className="text-accent inline-flex items-center gap-1.5"><Clock className="w-3 h-3" /> {t('pass.wallet.stopN', { n: s.position })} · {s.timeSlot}</span>
                      {s.redeemedAt && <span className="inline-flex items-center gap-1 text-accent"><Check className="w-3 h-3" /> {t('pass.wallet.redeemedBadge')}</span>}
                    </div>
                    <h2 className="mt-1.5 text-xl font-display font-bold leading-snug">{s.title}</h2>
                    <p className="mt-1 text-sm text-muted-foreground inline-flex items-center gap-1.5"><MapPin className="w-3 h-3 text-accent shrink-0" /> {s.venue}</p>
                  </div>
                </div>

                <div className="mt-4 border-l-2 border-accent/60 pl-3">
                  <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.18em] text-accent">{t('pass.wallet.menu')}</p>
                  <p className="text-sm">{s.menu} <span className="text-muted-foreground tabular-nums">· {t('pass.wallet.value', { value: thb(s.storeValueSatang) })}</span></p>
                </div>

                {s.why && (
                  <div className="mt-4">
                    <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.18em] text-muted-foreground">{t('pass.wallet.why')}</p>
                    <p className="mt-1 text-sm text-foreground/85 leading-relaxed">{s.why}</p>
                  </div>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button onClick={() => navigateTo({ lat: s.lat, lng: s.lng, label: `${s.venue} ${route.city}` })}
                    className="h-12 rounded-2xl border border-border surface-2 text-sm font-bold inline-flex items-center justify-center gap-2"><Navigation className="w-4 h-4 text-accent" /> {t('pass.wallet.directions')}</button>
                  {s.redeemedAt ? (
                    <div className="h-12 rounded-2xl border border-accent/40 bg-accent/10 text-accent text-sm font-bold inline-flex items-center justify-center gap-1.5 text-center px-2"><Check className="w-4 h-4" /> {t('pass.wallet.redeemed', { time: fmtTime(s.redeemedAt) })}</div>
                  ) : (
                    <button onClick={() => setRedeeming(s)} disabled={!usable} className="h-12 rounded-2xl bg-gradient-accent text-accent-foreground text-sm font-bold disabled:opacity-40">{t('pass.wallet.redeem')}</button>
                  )}
                </div>

                {s.redeemedAt && <GuestbookBox token={token} stop={s} initial={noteFor(s.id)} />}
              </div>
            </li>
          ))}
        </ol>

        {done > 0 && (
          <button onClick={() => setRecap(true)} className="mt-6 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold inline-flex items-center justify-center gap-2 glow-accent">
            <ImageDown className="w-4 h-4" /> {allDone ? t('pass.wallet.recapDone') : t('pass.wallet.recapPartial')}
          </button>
        )}
        <p className="mt-8 text-center text-sm text-muted-foreground">{t('pass.wallet.helpLead')} <a href={`mailto:${SUPPORT_EMAIL}`} className="underline text-accent">{SUPPORT_EMAIL}</a></p>
        <OperatorBlock className="mt-3 text-center" />
      </main>

      {redeeming && (
        <RedeemScreen token={token} passRef={order.ref} stop={redeeming} total={total} shareUrl={shareUrl} onClose={() => setRedeeming(null)} onDone={() => { setRedeeming(null); load(); }} />
      )}
      {recap && <RecapCard route={route} shareUrl={shareUrl} onClose={() => setRecap(false)} />}
    </div>
  );
};

export default PassWallet;
