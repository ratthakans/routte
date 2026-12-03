'use client';
// /pass/:slug — the Route Pass sales page (prerendered; the sample pass is its first paint,
// then the live route from pass_route_public replaces it). noindex until passes are on sale.
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Clock, Loader2, MapPin, ShieldCheck, Ticket } from 'lucide-react';
import PageMeta from '@/components/seo/PageMeta';
import { EMAIL_RE, fetchRoute, isMock, joinPassWaitlist, captureRef, partnerName, startCheckout, thb, toRoute, trackGuestPass, trackPass, type PassErrorCode, type PassRoute } from '@/lib/pass';
import { PassHeader, PassLoading, PassNotFound } from '@/views/pass/PassChrome';
import StopThumb from '@/views/pass/StopThumb';
import Faq from '@/views/Faq';
import { useLang } from '@/views/pass/useLang';
import { SUPPORT_EMAIL, checkoutOpen, operatorFilled, operatorLine, operatorName, showVat } from '@/web/operator';
import OperatorBlock from '@/web/OperatorBlock';

const PassSalesPage = ({ initial = null }: { initial?: Record<string, unknown> | null }) => {
  const { t } = useTranslation();
  const lang = useLang();
  const { slug = '' } = useParams<{ slug: string }>();
  // The server rendered the live route (when the backend was reachable), so the first paint is real data. The sample
  // route only ever appears with ?mock=1, labelled as a sample.
  const [route, setRoute] = useState<PassRoute | null>(() => (initial ? toRoute(initial, lang) : null));
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>(initial ? 'ready' : 'loading');
  const [sample, setSample] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(checkoutOpen()); // mock mode (sample data, no payment) can show the buy flow
  const [partner, setPartner] = useState<string | null>(null);
  const [soon, setSoon] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<PassErrorCode | 'bad_email' | null>(null);

  useEffect(() => {
    let off = false;
    const ref = captureRef();
    if (ref) partnerName(ref).then((n) => { if (!off) setPartner(n); });
    setOpen(checkoutOpen() || isMock());
    fetchRoute(slug, lang).then((r) => {
      if (off) return;
      if (r) { setRoute(r); setState('ready'); setSample(isMock());  } else if (!initial) setState('missing');
    }).catch(() => { if (!off && !initial) setState('missing'); });
    return () => { off = true; };
  }, [slug, lang, initial]);

  // One view per page, whether the pass is on sale or still "coming soon" (the event says which).
  const viewed = useRef(false);
  const shown = route !== null && state === 'ready';
  useEffect(() => {
    if (!shown || viewed.current) return;
    viewed.current = true;
    trackPass('pass_sales_viewed', { slug, state: checkoutOpen() || isMock() ? 'on_sale' : 'coming_soon', lang });
  }, [shown, slug, lang]);

  const notify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (soon === 'busy') return;
    if (!EMAIL_RE.test(email.trim())) { setError('bad_email'); return; }
    setSoon('busy'); setError(null);
    const r = await joinPassWaitlist(email, slug);
    if (r.ok) { setSoon('done'); trackPass('pass_waitlist_joined', { slug }); } else { setSoon('idle'); setError(r.code ?? 'unknown'); }
  };

  // Sticky call to action (phones): shown until the form itself is on screen, so the buy button is never only at the very bottom.
  const [formVisible, setFormVisible] = useState(false);
  useEffect(() => {
    const el = document.getElementById('buy');
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setFormVisible(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [route, open]);

  const buy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!route || busy) return;
    if (!EMAIL_RE.test(email.trim())) { setError('bad_email'); return; }
    setBusy(true); setError(null);
    trackGuestPass('pass_buy_click', { slug });
    const res = await startCheckout({ slug, email, name, lang });
    if (res.ok) { window.location.assign(res.data!.url); return; }
    setBusy(false); setError(res.code ?? 'unknown');
  };

  if (state === 'loading') return <PassLoading />;
  if (state === 'missing' || !route) return <PassNotFound />;

  const save = route.storeValueSatang - route.priceSatang;
  const input = 'w-full h-12 px-4 rounded-2xl border border-border surface-2 text-base text-foreground outline-none focus:border-accent';
  return (
    <div className="min-h-dvh bg-background text-foreground pb-28">
      <PageMeta path={`/pass/${slug}`} title={t('pass.meta.salesTitle', { title: route.title })} description={t('pass.meta.salesDesc')} noindex alternates />
      <PassHeader />

      <section className="relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(70% 60% at 85% 0%, hsl(var(--accent) / 0.22), transparent 70%)' }} />
        <div className="relative max-w-xl mx-auto px-5 pt-10 pb-8">
          {sample && <p role="note" className="mb-3 rounded-xl border border-accent/40 bg-accent/10 px-3 py-2 text-xs font-semibold">{t('pass.sampleNote')}</p>}
          {partner && <p className="mb-2 text-sm text-muted-foreground">{t('pass.sales.fromPartner', { code: partner })}</p>}
          <p className="text-xs font-mono-data uppercase tracking-[0.2em] text-accent">{t('pass.sales.eyebrow', { city: route.city, area: route.area })}</p>
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-mono-data uppercase tracking-[0.16em] text-accent">
            <Ticket className="w-3 h-3" /> {t('pass.sales.vibeLabel')} · {t(`pass.vibe.${route.vibe}.name`)}
          </div>
          <h1 className="mt-4 text-4xl md:text-5xl font-display font-bold leading-[1.05] tracking-tight text-balance">{route.title}</h1>
          <p className="mt-4 text-base text-muted-foreground leading-relaxed">{route.blurb}</p>
          {/* Photo first: the hero when the route has one, a designed block until then. */}
          <div className="mt-6 rounded-3xl overflow-hidden border border-border aspect-[3/2] bg-gradient-to-br from-accent/25 to-card">
            {route.heroUrl && <img src={route.heroUrl} alt="" width={1200} height={800} decoding="async" {...{ fetchpriority: 'high' }} className="w-full h-full object-cover" />}
          </div>

          <div className="mt-7 rounded-3xl border border-border bg-card p-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('pass.sales.youPay')}</p>
                <p className="mt-1 font-display font-bold text-5xl tabular-nums leading-none">{thb(route.priceSatang)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('pass.sales.storeValue')}</p>
                <p className="mt-1 font-display font-bold text-3xl tabular-nums leading-none text-accent">{thb(route.storeValueSatang)}</p>
              </div>
            </div>
            {save > 0 && <p className="mt-4 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm font-semibold">{t('pass.sales.saveLine', { save: thb(save) })}</p>}
            <p className="mt-3 text-xs text-muted-foreground">{showVat() ? `${t('pass.sales.includesVat')} · ` : ''}{t('pass.sales.validDays', { n: route.validDays })}</p>
          </div>
        </div>
      </section>

      <section className="max-w-xl mx-auto px-5">
        <h2 className="text-xl font-display font-bold">{route.kind === 'half' ? t('pass.sales.halfTitle') : t('pass.sales.stopsTitle')}</h2>
        <ol className="mt-5 space-y-3">
          {route.stops.map((s) => (
            <li key={s.id} className="rounded-3xl border border-border surface-2 p-5">
              <div className="flex gap-4">
                <StopThumb src={s.photoUrl} position={s.position} size={88} />
                <div className="min-w-0">
                  <div className="flex items-center justify-between gap-3 text-xs font-mono-data uppercase tracking-[0.16em]">
                    <span className="text-accent inline-flex items-center gap-1.5"><Clock className="w-3 h-3" /> {t('pass.sales.stopMeta', { n: s.position, time: s.timeSlot })}</span>
                    <span className="text-muted-foreground tabular-nums">{t('pass.sales.valueAt', { value: thb(s.storeValueSatang) })}</span>
                  </div>
                  <h3 className="mt-1.5 text-lg font-display font-bold leading-snug">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground inline-flex items-center gap-1.5"><MapPin className="w-3 h-3 text-accent shrink-0" /> {s.venue}</p>
                </div>
              </div>
              {s.why && <p className="mt-3 text-sm text-foreground/85 leading-relaxed">{s.why}</p>}
              <div className="mt-3 border-l-2 border-accent/60 pl-3">
                <p className="text-[10px] font-mono-data font-bold uppercase tracking-[0.18em] text-accent">{t('pass.sales.youGet')}</p>
                <p className="text-sm text-foreground/90">{s.menu}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="max-w-xl mx-auto px-5 mt-10">
        <h2 className="text-xl font-display font-bold">{t('pass.sales.howTitle')}</h2>
        <ol className="mt-4 grid gap-3">
          {(['how1', 'how2', 'how3'] as const).map((k, i) => (
            <li key={k} className="flex gap-4 rounded-2xl border border-border p-4">
              <span className="font-mono-data text-accent text-sm font-bold">0{i + 1}</span>
              <div><p className="font-display font-bold">{t(`pass.sales.${k}t`)}</p><p className="text-sm text-muted-foreground mt-0.5">{t(`pass.sales.${k}b`)}</p></div>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-sm text-muted-foreground leading-relaxed flex gap-2"><Check className="w-4 h-4 text-accent shrink-0 mt-0.5" /> {t('pass.sales.rules')}</p>
      </section>

      <Faq className="max-w-xl mx-auto px-5 mt-12" />

      {!open ? (
        /* Not on sale yet (no operator on file): the route stays visible; the one action is "email me when it opens". */
        <form onSubmit={notify} id="buy" className="max-w-xl mx-auto px-5 mt-10 scroll-mt-20">
          <div className="rounded-3xl border border-accent/40 bg-card p-5">
            <h2 className="text-xl font-display font-bold">{t('operator.soonTitle')}</h2>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t('operator.soonBody')}</p>
            <p className="mt-2 text-sm text-muted-foreground">{t('operator.soonPrice', { price: thb(route.priceSatang), value: thb(route.storeValueSatang) })}</p>
            {soon === 'done' ? (
              <p role="status" className="mt-4 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm font-semibold flex items-center gap-2"><Check className="w-4 h-4 text-accent" /> {t('operator.soonDone')}</p>
            ) : (
              <>
                <label htmlFor="pass-email" className="mt-4 block text-sm font-semibold">{t('pass.sales.emailLabel')}</label>
                <input id="pass-email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('pass.sales.emailPh')} maxLength={200} className={`mt-1.5 ${input}`} />
                {error && <p role="alert" className="mt-3 text-sm text-red-300">{t(`pass.err.${error}`)}</p>}
                <button type="submit" disabled={soon === 'busy'} className="mt-4 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-base flex items-center justify-center gap-2 glow-accent disabled:opacity-70">
                  {soon === 'busy' ? <Loader2 className="w-4 h-4 animate-spin" /> : null} {t('operator.soonCta')}
                </button>
                <p className="mt-3 text-xs text-muted-foreground text-center">{t('operator.soonNote')}</p>
              </>
            )}
          </div>
          <p className="mt-5 text-sm text-muted-foreground text-center">
            <Link to="/terms" className="text-accent underline underline-offset-2">{t('pass.sales.terms')}</Link>{' · '}
            <Link to="/privacy" className="text-accent underline underline-offset-2">{t('pass.sales.privacy')}</Link>{' · '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="text-accent underline underline-offset-2">{SUPPORT_EMAIL}</a>
          </p>
          {lang === 'zh' && <p className="text-xs text-muted-foreground text-center" lang="zh-Hans">{t('pass.sales.legalNote')}</p>}
        </form>
      ) : (
      <form onSubmit={buy} id="buy" className="max-w-xl mx-auto px-5 mt-10 scroll-mt-20">
        <div className="rounded-3xl border border-accent/40 bg-card p-5">
          <h2 className="text-xl font-display font-bold">{t('pass.sales.checkoutTitle')}</h2>
          <label htmlFor="pass-email" className="mt-4 block text-sm font-semibold">{t('pass.sales.emailLabel')}</label>
          <input id="pass-email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('pass.sales.emailPh')} maxLength={200} className={`mt-1.5 ${input}`} />
          <label htmlFor="pass-name" className="mt-3 block text-sm font-semibold">{t('pass.sales.nameLabel')}</label>
          <input id="pass-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('pass.sales.namePh')} maxLength={80} className={`mt-1.5 ${input}`} />
          {error && <p role="alert" className="mt-3 text-sm text-red-300">{t(`pass.err.${error}`)}</p>}
          <button type="submit" disabled={busy}
            className="mt-4 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-base flex items-center justify-center gap-2 glow-accent active:scale-[0.99] transition-transform disabled:opacity-70">
            {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> {t('pass.sales.buying')}</> : <>{t('pass.sales.buy')} · {thb(route.priceSatang)} <ArrowRight className="w-4 h-4" /></>}
          </button>
          <p className="mt-3 text-xs text-muted-foreground text-center">{t('pass.sales.buyNote')}</p>
        </div>

        {/* Before paying: who sells it, what's included, validity, refunds, support, payment. */}
        <div className="mt-5 rounded-2xl border border-border p-4 text-sm text-muted-foreground space-y-2.5">
          <p className="flex gap-2"><ShieldCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" /> <span>{operatorFilled() ? <>{t('operator.soldBy', { name: operatorName() })} · {operatorLine(lang === 'th' ? 'th' : 'en').split(' · ').slice(1).join(' · ')}</> : t('operator.soldByBrand')}</span></p>
          <p>{showVat() ? `${t('pass.sales.includesVat')} · ` : ''}{t('pass.sales.validDays', { n: route.validDays })}</p>
          <p>{t('pass.sales.included', { value: thb(route.storeValueSatang), n: route.stops.length })}</p>
          <p>{t('pass.sales.paymentMethods')}</p>
          <p>{t('pass.sales.trust')}</p>
          <p>{t('pass.sales.refundNote')} <Link to="/terms#refunds" className="text-accent underline underline-offset-2">{t('pass.sales.readTerms')}</Link></p>
          <p>
            <Link to="/terms" className="text-accent underline underline-offset-2">{t('pass.sales.terms')}</Link>{' · '}
            <Link to="/privacy" className="text-accent underline underline-offset-2">{t('pass.sales.privacy')}</Link>{' · '}
            <a href={`mailto:${SUPPORT_EMAIL}`} className="text-accent underline underline-offset-2">{SUPPORT_EMAIL}</a>
          </p>
          {lang === 'zh' && <p className="text-xs text-muted-foreground text-center" lang="zh-Hans">{t('pass.sales.legalNote')}</p>}
        </div>
      </form>
      )}
      {!formVisible && (
        <div className="fixed bottom-0 inset-x-0 z-30 px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-background via-background/95 to-transparent md:hidden">
          <a href="#buy" className="w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-base flex items-center justify-center gap-2 glow-accent active:scale-[0.99] transition-transform">
            {open ? <>{t('pass.sales.buy')} · {thb(route.priceSatang)}</> : t('operator.soonCta')} <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      )}
    </div>
  );
};

export default PassSalesPage;
