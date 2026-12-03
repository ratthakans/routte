'use client';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Loader2, MapPin, Smartphone, Store, Ticket } from 'lucide-react';
import { setLanguage } from '@/i18n';
import { useReveal } from '@/web/useReveal';
import { useWeb } from '@/compat/context';
import ThaiSafe from '@/compat/ThaiSafe';
import PageMeta from '@/components/seo/PageMeta';
import OperatorBlock from '@/web/OperatorBlock';
import { APP_LIVE } from '@/web/flags';
import { EMAIL_RE, joinPassWaitlist, thb, toRoute, VIBE_KEYS, type PassRoute } from '@/lib/pass';
import Faq from './Faq';

const BUSINESS = 'https://partner.routte.to';

/** The home page: one product, the Route Pass. Routes come from the backend (server-rendered, refreshed every few minutes). */
const Landing = ({ routes: raw = [] }: { routes?: Record<string, unknown>[] }) => {
  const { t } = useTranslation();
  const { lang } = useWeb();
  useReveal();
  const routes: PassRoute[] = raw.map((r) => toRoute(r, lang));
  const steps = ['how1', 'how2', 'how3'] as const;

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      <PageMeta path="/" title={t('site.meta.landingTitle')} description={t('site.meta.landingDesc')} />

      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-5 h-14">
          <span className="font-logo text-lg">ROUTTE</span>
          <div className="flex items-center gap-2">
            <a href={BUSINESS} className="hidden sm:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">{t('home.forBusiness')}</a>
            {APP_LIVE && <Link to="/app" className="hidden sm:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">{t('getapp.nav')}</Link>}
            <div className="flex items-center gap-0.5 p-0.5 rounded-full border border-border surface-2">
              {(['th', 'en'] as const).map((lng) => (
                <button key={lng} onClick={() => setLanguage(lng)} aria-pressed={lang === lng}
                  className={`px-3 h-9 rounded-full text-xs font-bold transition-colors ${lang === lng ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                  {lng === 'th' ? 'ไทย' : 'EN'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* 1 · The offer */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(60% 50% at 80% 0%, hsl(var(--accent) / 0.2), transparent 70%)' }} />
        <div className="relative max-w-6xl mx-auto px-5 pt-14 pb-14 md:pt-24 md:pb-20">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent border border-accent/30 bg-accent/10 rounded-full px-3 py-1">
            <MapPin className="w-3 h-3" /> {t('home.eyebrow')}
          </div>
          <h1 className={`mt-5 text-[44px] md:text-7xl font-display font-bold tracking-tight text-balance max-w-3xl ${lang === 'th' ? 'leading-[1.2]' : 'leading-[1.02]'}`}>{t('home.title')}</h1>
          <p className="mt-5 text-base md:text-xl text-muted-foreground max-w-2xl leading-relaxed">{t('home.body')}</p>
          <ul className="mt-5 flex flex-wrap gap-2" aria-label="">
            {(t('home.chips', { returnObjects: true }) as unknown as string[]).map((c) => (
              <li key={c} className="inline-flex items-center gap-1.5 rounded-full border border-border surface-2 px-3 h-8 text-xs font-semibold"><Check className="w-3.5 h-3.5 text-accent" /> {c}</li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href="#routes" className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
              <Ticket className="w-4 h-4" /> {t('home.ctaPick')}
            </a>
            <a href="#how" className="h-[52px] px-5 rounded-2xl border border-border surface-2 text-foreground font-bold text-sm inline-flex items-center gap-2">{t('home.ctaHow')} <ArrowRight className="w-4 h-4 text-accent" /></a>
          </div>
        </div>
      </section>

      {/* 2 · Route picker */}
      <section id="routes" className="max-w-6xl mx-auto px-5 pb-16 md:pb-24 scroll-mt-20">
        <h2 className="text-2xl md:text-4xl font-display font-bold">{t('home.routesTitle')}</h2>
        {routes.length > 0 ? (
          <ul className="mt-6 grid gap-4 md:grid-cols-2">
            {routes.map((r) => (
              <li key={r.slug} className="reveal">
                <Link to={`/pass/${r.slug}`} className="group block rounded-3xl border border-border surface-2 overflow-hidden hover:border-accent/50 transition-colors">
                  <div className="aspect-[16/9] bg-gradient-to-br from-accent/25 to-card">
                    {r.heroUrl && <img src={r.heroUrl} alt="" width={800} height={450} loading="lazy" decoding="async" className="w-full h-full object-cover" />}
                  </div>
                  <div className="p-5">
                    <p className="text-[11px] font-mono-data uppercase tracking-[0.18em] text-accent">{r.area} · {t(`pass.vibe.${r.vibe}.name`)}</p>
                    <h3 className="mt-1.5 text-xl font-display font-bold leading-snug">{r.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{r.blurb}</p>
                    <p className="mt-4 flex items-center justify-between text-sm">
                      <span className="text-muted-foreground tabular-nums">{t('home.routeStops', { n: r.stops.length })} · <span className="text-foreground font-bold">{thb(r.priceSatang)}</span></span>
                      <span className="inline-flex items-center gap-1 font-bold text-accent">{t('home.routeSee')} <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" /></span>
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : <RoutesSoon />}
      </section>

      {/* 3 · Vibes */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <h2 className="text-2xl md:text-4xl font-display font-bold text-balance">{t('home.vibesTitle')}</h2>
        <p className="mt-2 text-muted-foreground max-w-xl">{t('home.vibesBody')}</p>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {VIBE_KEYS.map((v, i) => (
            <li key={v} className="reveal rounded-3xl border border-border surface-2 p-6" style={{ ['--d' as string]: `${i * 0.06}s` }}>
              <p className="text-[11px] font-mono-data text-accent">0{i + 1}</p>
              <h3 className="mt-2 text-lg font-display font-bold">{t(`pass.vibe.${v}.name`)}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{t(`pass.vibe.${v}.tagline`)}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* 4 · What you pay and what you get */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="rounded-3xl bg-gradient-accent text-accent-foreground p-8 md:p-12">
          <h2 className="text-2xl md:text-4xl font-display font-bold text-balance">{t('home.valueTitle')}</h2>
          <p className="mt-3 max-w-2xl text-base md:text-lg leading-relaxed opacity-90">{t('home.valueBody')}</p>
        </div>
      </section>

      {/* 5 · How it works */}
      <section id="how" className="max-w-6xl mx-auto px-5 pb-16 md:pb-24 scroll-mt-20">
        <h2 className="text-2xl md:text-4xl font-display font-bold">{t('home.howTitle')}</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {steps.map((k, i) => (
            <li key={k} className="reveal rounded-3xl border border-border surface-2 p-6">
              <p className="text-[11px] font-mono-data text-accent">0{i + 1}</p>
              <h3 className="mt-2 text-xl font-display font-bold">{t(`pass.sales.${k}t`)}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t(`pass.sales.${k}b`)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* 6 · FAQ */}
      <Faq className="max-w-3xl mx-auto px-5 pb-16 md:pb-24" />

      {/* 7 · For venues */}
      <section className="max-w-6xl mx-auto px-5 pb-20">
        <div className="rounded-3xl border border-border surface-2 p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <p className="font-display font-bold text-lg flex items-center gap-2"><Store className="w-5 h-5 text-accent" /> {t('home.venues')}</p>
          <a href={BUSINESS} className="shrink-0 inline-flex items-center gap-2 h-12 px-5 rounded-full border border-border text-sm font-semibold hover:border-accent/40 transition-colors">{t('home.venuesCta')} <ArrowRight className="w-4 h-4" /></a>
        </div>
      </section>

      <footer className="border-t border-border/50">
        <div className="max-w-6xl mx-auto px-5 pt-6"><OperatorBlock className="text-center sm:text-left" /></div>
        <div className="max-w-6xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-center sm:text-left">
            <span className="font-logo text-sm">ROUTTE</span>
            <p className="text-[11px] text-muted-foreground mt-0.5"><ThaiSafe text={t('site.descriptor')} /></p>
          </div>
          <div className="flex items-center gap-5 text-[13px] text-muted-foreground flex-wrap justify-center">
            <a href={BUSINESS} className="hover:text-foreground py-2">{t('home.forBusiness')}</a>
            {APP_LIVE && <Link to="/app" className="hover:text-foreground py-2 inline-flex items-center gap-1"><Smartphone className="w-3.5 h-3.5" /> {t('getapp.nav')}</Link>}
            <Link to="/support" className="hover:text-foreground py-2">{t('home.support')}</Link>
            <Link to="/privacy" className="hover:text-foreground py-2">{t('home.privacy')}</Link>
            <Link to="/terms" className="hover:text-foreground py-2">{t('home.terms')}</Link>
          </div>
          <span className="text-[11px] text-muted-foreground">{t('home.rights')}</span>
        </div>
      </footer>
    </div>
  );
};

/** No routes on sale yet: say so, and take an email for the day they open. */
const RoutesSoon = () => {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'bad'>('idle');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === 'busy') return;
    if (!EMAIL_RE.test(email.trim())) { setState('bad'); return; }
    setState('busy');
    const r = await joinPassWaitlist(email, 'home');
    setState(r.ok ? 'done' : 'idle');
  };
  return (
    <form onSubmit={submit} className="mt-6 rounded-3xl border border-accent/40 bg-card p-6 max-w-xl">
      <p className="text-sm text-muted-foreground leading-relaxed">{t('home.routesEmpty')}</p>
      {state === 'done' ? (
        <p role="status" className="mt-4 text-sm font-semibold flex items-center gap-2"><Check className="w-4 h-4 text-accent" /> {t('home.waitDone')}</p>
      ) : (
        <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="home-email" className="sr-only">{t('pass.sales.emailLabel')}</label>
          <input id="home-email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('pass.sales.emailPh')} maxLength={200}
            className="w-full sm:flex-1 h-12 px-4 rounded-2xl border border-border surface-2 text-base text-foreground outline-none focus:border-accent" />
          <button type="submit" disabled={state === 'busy'} className="h-12 px-5 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60">
            {state === 'busy' && <Loader2 className="w-4 h-4 animate-spin" />} {t('operator.soonCta')}
          </button>
        </div>
      )}
      {state === 'bad' && <p role="alert" className="mt-2 text-sm text-red-300">{t('pass.err.bad_email')}</p>}
    </form>
  );
};

export default Landing;
