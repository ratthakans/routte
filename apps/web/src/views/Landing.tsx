'use client';
import { useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { setLanguage } from '@/i18n';
import { useReveal } from '@/web/useReveal';
import AppLink from '@/compat/AppLink';
import { MapPin, ArrowRight, ChevronRight, Check, Store, Footprints, Navigation, Users, Sparkles, ArrowUp, Wrench } from 'lucide-react';
import ThaiSafe from '@/compat/ThaiSafe';
import OperatorBlock from '@/web/OperatorBlock';
import PageMeta from '@/components/seo/PageMeta';
// Real photographs of Chiang Mai (CC0 / public domain, the same set as the
// launch keynote; credits on /how-routte-chooses). They replaced generated
// images whose shop signs carried made-up Thai, and an elephant-camp tile.
import heroImg from '@/assets/landing/lanterns.webp';
import heroImg800 from '@/assets/landing/lanterns-800.webp';
import phChedi from '@/assets/landing/chedi.webp';
import phPalm from '@/assets/landing/palm.webp';
import phPotter from '@/assets/landing/potter.webp';
import phHands from '@/assets/landing/hands.webp';
import phCart from '@/assets/landing/cart.webp';
import phKids from '@/assets/landing/kids.webp';
import phDog from '@/assets/landing/dog.webp';
import phScript from '@/assets/landing/script.webp';
// Small thumbnails inside the sample Routte card only.
import expFood from '@/assets/stop-food.webp';
import expCoffee from '@/assets/stop-coffee.webp';
import expMarket from '@/assets/stop-market.webp';
import expViewpoint from '@/assets/stop-viewpoint.webp';

const BUSINESS = 'https://partner.routte.to';

const EXPERIENCES = [
  { img: phPotter.src, id: 'potter' }, { img: phChedi.src, id: 'chedi' },
  { img: phCart.src, id: 'cart' }, { img: phKids.src, id: 'kids' },
  { img: phPalm.src, id: 'palm' }, { img: phDog.src, id: 'dog' },
  { img: phHands.src, id: 'hands' }, { img: phScript.src, id: 'script' },
];

// The hero shows the product's one output: a short Routte where every stop
// says why it was picked. Illustrative stops — no real venue is named.
const ARTIFACT = [
  { id: 's1', img: expFood.src, time: '13:10' },
  { id: 's2', img: expMarket.src, time: '14:20' },
  { id: 's3', img: expCoffee.src, time: '15:15' },
  { id: 's4', img: expViewpoint.src, time: '16:10', hero: true },
];

/** Mouse-parallax 3D tilt (CSS variables, no animation library). Pointer devices only — touch keeps the resting pose. */
const TiltCard = ({ children }: { children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  const set = (rx: number, ry: number) => { ref.current?.style.setProperty('--rx', `${rx}deg`); ref.current?.style.setProperty('--ry', `${ry}deg`); };
  return (
    <div
      ref={ref}
      onPointerMove={(e) => {
        if (e.pointerType === 'touch' || !ref.current) return;
        const r = ref.current.getBoundingClientRect();
        set(6 - ((e.clientY - r.top) / r.height) * 12, ((e.clientX - r.left) / r.width) * 12 - 6);
      }}
      onPointerLeave={() => set(0, 0)}
      className="tilt"
    >
      {children}
    </div>
  );
};

/** "Your afternoon Routte" — the thing the app makes, as the hero visual. */
const RouteArtifact = () => {
  const { t } = useTranslation();
  return (
    <div className="relative mx-auto w-full max-w-[400px] rounded-3xl overflow-hidden border border-border bg-card shadow-elevated">
      <div className="p-5 pb-3">
        <p className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent">{t('landing.artifact.eyebrow')}</p>
        <p className="mt-1 text-[12px] font-mono-data text-muted-foreground">{t('landing.artifact.meta')}</p>
      </div>
      <ol className="px-5 pb-5 space-y-2.5">
        {ARTIFACT.map((s, i) => (
          <li key={s.id} className={`rounded-2xl border p-2.5 ${s.hero ? 'border-accent/50 bg-accent/5' : 'border-border'}`}>
            <div className="flex items-center gap-2.5">
              <img src={s.img} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" loading="lazy" decoding="async" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-mono-data text-muted-foreground">0{i + 1} · {s.time}</p>
                <p className="text-sm font-display font-bold text-foreground leading-tight truncate">{t(`landing.artifact.${s.id}.name`)}</p>
              </div>
            </div>
            <div className="mt-2 border-l-2 border-accent/60 pl-2">
              <p className="text-[8.5px] font-mono-data font-bold uppercase tracking-[0.18em] text-accent">{t('route.whyPicked')}</p>
              <p className="text-[11.5px] leading-snug text-foreground/85">{t(`landing.artifact.${s.id}.why`)}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="px-5 pb-5">
        <div className="h-11 rounded-2xl bg-gradient-accent text-accent-foreground text-sm font-bold flex items-center justify-center gap-2">
          {t('landing.artifact.start')} <ArrowRight className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
};

/**
 * The First 300, counted live: places in the city with something a local
 * has told us. Read from the public heard_stats() RPC
 * (migration 20261017120000_align_keynote) → { city, heard, target, places }.
 * It starts low on purpose — the site says where the city actually is. If the
 * call fails (e.g. the site ships before the function), the counter simply
 * isn't shown; the copy around it still stands on its own.
 */
type First300 = { heard: number; target: number };
const readFirst300 = (data: unknown): First300 | null => {
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
  const heard = Number(row?.heard);
  const target = Number(row?.target) || 300;
  return row && Number.isFinite(heard) && heard >= 0 ? { heard, target } : null;
};
const First300Counter = () => {
  const { t } = useTranslation();
  const [s, setS] = useState<First300 | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let off = false;
    const load = () => {
      // The Supabase client is fetched only when this section scrolls into view, so it stays off first paint.
      import('@/integrations/supabase/client').then(({ supabase }) => (supabase as unknown as { rpc: (fn: string, args: object) => Promise<{ data: unknown; error: unknown }> }).rpc('heard_stats', { p_city: 'Chiang Mai' }))
        .then(({ data, error }: { data: unknown; error: unknown }) => { if (!off && !error) setS(readFirst300(data)); })
        .catch(() => {});
    };
    const el = anchor.current;
    if (!el || typeof IntersectionObserver === 'undefined') { load(); return () => { off = true; }; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '200px' });
    io.observe(el);
    return () => { off = true; io.disconnect(); };
  }, []);
  if (!s) return <div ref={anchor} aria-hidden />;
  const pct = Math.min(100, (s.heard / s.target) * 100);
  return (
    <div className="mt-8">
      <p className="font-mono-data text-sm text-foreground tabular-nums" aria-live="polite">
        <span className="text-muted-foreground">{t('landing.k.heard')}</span>{' '}
        <span className="text-accent font-bold text-3xl md:text-4xl">{s.heard}</span>
        <span className="text-muted-foreground"> / {s.target}</span>
      </p>
      <div className="mt-3 h-1.5 rounded-full bg-border overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={s.target} aria-valuenow={s.heard} aria-label={t('landing.k.f300Eyebrow')}>
        <div className="h-full bg-gradient-accent" style={{ width: `${Math.max(pct, 1)}%` }} />
      </div>
    </div>
  );
};

const Eyebrow = ({ children }: { children: ReactNode }) => (
  <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{children}</div>
);

const Landing = () => {
  const { t, i18n } = useTranslation();
  useReveal();
  const lang = i18n.language === 'th' ? 'th' : 'en';
  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      <PageMeta path="/" title={t('site.meta.landingTitle')} description={t('site.meta.landingDesc')}>
        {/* Start the hero image (the LCP element) before the stylesheet and scripts finish. */}
        <link rel="preload" as="image" {...{ imageSrcSet: `${heroImg800.src} 800w, ${heroImg.src} 1800w`, imageSizes: '100vw', fetchPriority: 'high' }} href={heroImg800.src} />
      </PageMeta>
      {/* Nav */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-6xl mx-auto flex items-center justify-between px-5 h-14">
          <span className="font-logo text-lg">ROUTTE</span>
          <div className="flex items-center gap-2">
            <a href={BUSINESS} className="hidden sm:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">{t('landing.nav.business')}</a>
            <Link to="/app" className="hidden sm:inline text-[13px] text-muted-foreground hover:text-foreground transition-colors px-3 py-2">{t('getapp.nav')}</Link>
            <div className="flex items-center gap-0.5 p-0.5 rounded-full border border-border surface-2">
              {(['th', 'en'] as const).map((lng) => (
                <button key={lng} onClick={() => setLanguage(lng)}
                  className={`px-2.5 h-7 rounded-full text-[11px] font-bold transition-colors ${lang === lng ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                  {t(`landing.lang.${lng}`)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* 1 · The opening question — the keynote's first and last slide */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          {/* LCP image: 800w for phones, full size for wide screens, fetched at high priority. */}
          <img src={heroImg800.src} srcSet={`${heroImg800.src} 800w, ${heroImg.src} 1800w`} sizes="100vw" width={1800} height={1271} alt="" decoding="async"
            {...{ fetchPriority: 'high' }} className="w-full h-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-b from-background/80 via-background/90 to-background" />
          <div
            aria-hidden
            className="glow-pulse absolute inset-0 pointer-events-none"
            style={{ background: 'radial-gradient(55% 45% at 72% 28%, hsl(var(--accent) / 0.20), transparent 70%)' }}
          />
          <div className="absolute inset-0 noise opacity-50" />
        </div>
        <div className="relative max-w-6xl mx-auto px-5 pt-14 pb-16 md:pt-24 md:pb-24 grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent border border-accent/30 bg-accent/10 rounded-full px-3 py-1">
              <MapPin className="w-3 h-3" /> <ThaiSafe text={t('site.descriptor')} />
            </div>
            <p className="mt-6 text-base md:text-lg text-muted-foreground">{t('landing.k.heroPre')}</p>
            <h1 className="mt-1 text-[44px] md:text-7xl font-display font-bold leading-[1.02] tracking-tight text-balance">
              {t('landing.k.heroQ')}
            </h1>
            <p className="mt-5 text-base md:text-lg text-muted-foreground max-w-lg">{t('landing.k.heroBody')}</p>
            <p className="mt-6 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-[13px] font-semibold text-foreground max-w-lg">{t('landing.coming.line')}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <AppLink to="/demo" className="h-[52px] px-5 rounded-2xl border border-border surface-2 text-foreground font-bold text-sm inline-flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent" /> {t('landing.hero.r100')}
              </AppLink>
            </div>
          </div>
          <div>
            <TiltCard><RouteArtifact /></TiltCard>
          </div>
        </div>
      </section>

      {/* 2 · The problem — same list, same places, same corners */}
      <section className="max-w-6xl mx-auto px-5 pt-16 md:pt-24">
        <Eyebrow>{t('landing.k.problemEyebrow')}</Eyebrow>
        <div className="mt-6 grid md:grid-cols-[1.1fr_1fr] gap-10 items-end">
          <div>
            <p className="font-display font-bold leading-[1.02] tracking-tight text-5xl md:text-7xl">
              <span className="block">{t('landing.k.same1')}</span>
              <span className="block text-foreground/70">{t('landing.k.same2')}</span>
              <span className="block text-foreground/40">{t('landing.k.same3')}</span>
            </p>
            <p className="mt-5 text-base md:text-lg text-muted-foreground max-w-md">{t('landing.k.sameSub')}</p>
          </div>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <p className="text-[13px] text-muted-foreground">{t('landing.city.visitorsLead')}</p>
              <p className="mt-1 font-display font-bold tabular-nums leading-none text-4xl md:text-5xl">9.36<span className="block mt-1.5 text-base md:text-lg text-accent">{t('landing.city.visitorsUnit')}</span></p>
            </div>
            <div>
              <p className="text-[13px] text-muted-foreground">{t('landing.city.spendLead')}</p>
              <p className="mt-1 font-display font-bold tabular-nums leading-none text-4xl md:text-5xl text-accent">฿87,738<span className="block mt-1.5 text-base md:text-lg text-foreground">{t('landing.city.spendUnit')}</span></p>
            </div>
            <p className="col-span-2 text-xl md:text-2xl font-display font-bold text-balance">{t('landing.problem.title')}</p>
          </div>
        </div>
        <p className="mt-6 text-[11px] text-muted-foreground leading-relaxed max-w-3xl">{t('landing.city.source')}</p>
        <p className="mt-12 font-serif-editorial italic text-2xl md:text-4xl text-center text-balance text-foreground">{t('landing.k.listen')}</p>
      </section>

      {/* 3 · Google knows where. Routte knows why. */}
      <section className="max-w-6xl mx-auto px-5 py-20 md:py-32 text-center">
        <p className="font-display font-bold tracking-tight leading-[1.05] text-4xl md:text-7xl text-balance">
          <span className="block text-muted-foreground">{t('landing.k.where')}</span>
          <span className="block text-accent">{t('landing.k.why')}</span>
        </p>
        <p className="mt-8 font-logo text-xl">ROUTTE</p>
        <p className="mt-1 text-[11px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground"><ThaiSafe text={t('site.descriptor')} /></p>
        {/* Hub vs network — the one diagram in the keynote */}
        <div className="mt-10 mx-auto max-w-3xl grid sm:grid-cols-2 gap-6 text-left">
          <div className="flex items-center gap-4">
            <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0" aria-hidden>
              {[[10, 20], [70, 16], [8, 60], [72, 62], [40, 4], [40, 76]].map(([x, y], i) => (
                <g key={i}><line x1="40" y1="40" x2={x} y2={y} stroke="currentColor" className="text-muted-foreground" strokeWidth="1.5" /><circle cx={x} cy={y} r="3.5" className="fill-muted-foreground" /></g>
              ))}
              <circle cx="40" cy="40" r="11" className="fill-foreground" />
            </svg>
            <div>
              <p className="font-display font-bold">{t('landing.problem.decToday')}</p>
              <p className="text-[13px] text-muted-foreground">{t('landing.problem.decTodayBody')}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0 text-accent" aria-hidden>
              {([[12, 22, 40, 10], [40, 10, 68, 24], [68, 24, 62, 58], [62, 58, 34, 70], [34, 70, 10, 52], [10, 52, 12, 22], [12, 22, 40, 40], [40, 10, 40, 40], [68, 24, 40, 40], [62, 58, 40, 40], [34, 70, 40, 40], [10, 52, 40, 40]] as const).map(([a, b, c, d], i) => (
                <line key={i} x1={a} y1={b} x2={c} y2={d} stroke="currentColor" strokeWidth="1.5" />
              ))}
              {[[12, 22], [40, 10], [68, 24], [62, 58], [34, 70], [10, 52], [40, 40]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4.5" fill="currentColor" />)}
            </svg>
            <div>
              <p className="font-display font-bold text-accent">{t('landing.problem.decRoutte')}</p>
              <p className="text-[13px] text-muted-foreground">{t('landing.problem.decRoutteBody')}</p>
            </div>
          </div>
        </div>
      </section>

      {/* 4 · How it works — one question, a day, every stop says why */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <Eyebrow>{t('landing.k.howEyebrow')}</Eyebrow>
        <h2 className="mt-3 text-3xl md:text-5xl font-display font-bold text-balance leading-tight">{t('landing.k.howTitle')}</h2>
        <ol className="mt-8 grid md:grid-cols-3 gap-4">
          {(['s1', 's2', 's3'] as const).map((k, i) => (
            <li key={k} className="rounded-3xl border border-border surface-2 p-6">
              <p className="text-[11px] font-mono-data text-accent">0{i + 1}</p>
              <h3 className="mt-2 text-xl font-display font-bold">{t(`landing.k.${k}t`)}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t(`landing.k.${k}b`)}</p>
            </li>
          ))}
        </ol>
        <p className="mt-4 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-[13px] font-semibold text-foreground">{t('landing.k.silent')}</p>
        <div className="mt-4 grid md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-border p-5">
            <p className="text-sm font-display font-bold flex items-center gap-2"><Footprints className="w-4 h-4 text-accent" /> {t('landing.k.walkT')}</p>
            <p className="mt-1.5 text-sm text-muted-foreground">{t('landing.k.walkB')}</p>
          </div>
          <div className="rounded-2xl border border-border p-5">
            <p className="text-sm font-display font-bold flex items-center gap-2"><Navigation className="w-4 h-4 text-accent" /> {t('landing.k.passT')}</p>
            <p className="mt-1.5 text-sm text-muted-foreground">{t('landing.k.passB')}</p>
          </div>
        </div>
      </section>

      {/* The city's best moments have no signposts */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="mb-8 md:flex md:items-end md:justify-between md:gap-8">
          <h2 className="text-2xl md:text-3xl font-display font-bold max-w-md text-balance">{t('landing.exp.title')}</h2>
          <p className="mt-3 md:mt-0 text-sm text-muted-foreground max-w-xs">{t('landing.exp.body')}</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {EXPERIENCES.map((e, i) => (
            <div key={e.id} style={{ ['--d' as string]: `${(i % 4) * 0.06}s` }}
              className="reveal group relative rounded-2xl overflow-hidden aspect-[3/4] border border-border">
              <img src={e.img} alt={t(`landing.exp.${e.id}`)} loading="lazy" decoding="async"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-background/25 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-3">
                <p className="text-sm font-display font-bold text-foreground leading-tight">{t(`landing.exp.${e.id}`)}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">{t('landing.exp.credit')}</p>
      </section>

      {/* 5 · The three principles — what Routte will not sell */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <Eyebrow>{t('landing.turn.eyebrow')}</Eyebrow>
        <p className="mt-4 text-3xl md:text-5xl font-display font-bold text-balance leading-tight">{t('landing.turn.q')}</p>
        <p className="mt-3 text-sm text-muted-foreground">{t('landing.turn.qNote')}</p>
        <div className="mt-8 rounded-3xl bg-gradient-accent text-accent-foreground p-8 md:p-12">
          <p className="text-3xl md:text-5xl font-display font-bold text-balance leading-tight">{t('landing.turn.answer')}</p>
        </div>
        <div className="mt-4 grid md:grid-cols-3 gap-4">
          {([['r1', Users], ['r2', ArrowUp], ['r3', Check]] as const).map(([k, Icon], i) => (
            <div key={k} className="rounded-3xl border border-border surface-2 p-6">
              <p className="text-[11px] font-mono-data text-accent flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" /> 0{i + 1}</p>
              <h3 className="mt-2 text-lg font-display font-bold">{t(`landing.turn.${k}t`)}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t(`landing.turn.${k}b`)}</p>
            </div>
          ))}
        </div>
        <Link to="/how-routte-chooses" className="mt-4 text-[13px] font-bold text-accent inline-flex items-center gap-1">
          {t('howChooses.link')} · {t('landing.turn.rules')} <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </section>

      {/* 6 · 90 / 10 — Routte earns only when the venue does */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="rounded-3xl border border-border bg-card p-6 md:p-12">
          <Eyebrow>{t('landing.k.moneyEyebrow')}</Eyebrow>
          <h2 className="mt-3 text-2xl md:text-4xl font-display font-bold text-balance">{t('landing.k.moneyTitle')}</h2>
          <p className="mt-8 text-[11px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('landing.k.bill')}</p>
          <div className="mt-3 flex gap-1.5 h-24 md:h-28">
            <div className="rounded-2xl bg-gradient-accent text-accent-foreground p-4 flex flex-col justify-between" style={{ flex: 90 }}>
              <span className="text-[12px] font-semibold">{t('landing.k.venueGets')}</span>
              <span className="font-display font-bold text-3xl md:text-5xl tabular-nums leading-none">฿90</span>
            </div>
            <div className="rounded-2xl bg-foreground text-background p-2.5 md:p-3 flex flex-col justify-between min-w-[64px]" style={{ flex: 10 }}>
              <span className="text-[11px] font-semibold">{t('landing.k.routteGets')}</span>
              <span className="font-display font-bold text-xl md:text-2xl tabular-nums leading-none">฿10</span>
            </div>
          </div>
          <div className="mt-3 grid sm:grid-cols-2 gap-x-6 gap-y-1 text-[13px]">
            <p className="text-foreground font-semibold">{t('landing.k.venueWhen')}</p>
            <p className="text-muted-foreground sm:text-right">{t('landing.k.routteIncl')}</p>
          </div>
          <ul className="mt-6 space-y-2">
            {(['fullPrice', 'noFee', 'only'] as const).map((k) => (
              <li key={k} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                <Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {t(`landing.k.${k}`)}
              </li>
            ))}
          </ul>

          {/* Routte for Venues — tools, never reach. Not priced until it ships. */}
          <div className="mt-10 rounded-2xl border border-border surface-2 p-5 md:p-6">
            <Eyebrow>{t('landing.tools.eyebrow')}</Eyebrow>
            <h3 className="mt-2 text-xl md:text-2xl font-display font-bold">{t('landing.tools.title')}</h3>
            <ul className="mt-4 grid sm:grid-cols-2 gap-3">
              {(['t1', 't2', 't3', 't4'] as const).map((k) => (
                <li key={k} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                  <Wrench className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {t(`landing.tools.${k}`)}
                </li>
              ))}
            </ul>
            <p className="mt-4 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-[13px] font-semibold text-foreground">{t('landing.tools.note')}</p>
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a href={`${BUSINESS}/#register`}
              className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 active:scale-[0.98] transition-transform">
              <Store className="w-4 h-4" /> {t('landing.business.cta')}
            </a>
            <a href={BUSINESS} className="text-[13px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
              {t('landing.business.secondary')} <ChevronRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </section>

      {/* 8 · The First 300 — places we're listening to, one by one */}
      <section className="max-w-6xl mx-auto px-5 pb-16 md:pb-24">
        <div className="rounded-3xl border border-border surface-2 p-6 md:p-12 grid md:grid-cols-[auto_1fr] gap-6 md:gap-12 items-center">
          <p className="font-display font-bold leading-none tabular-nums text-accent text-8xl md:text-[160px]" aria-hidden>300</p>
          <div>
            <Eyebrow>{t('landing.k.f300Eyebrow')}</Eyebrow>
            <h2 className="mt-3 text-2xl md:text-4xl font-display font-bold text-balance">{t('landing.k.f300Title')}</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">{t('landing.k.f300Body')}</p>
            <First300Counter />
            <AppLink to="/demo" className="mt-4 inline-flex items-center gap-1 text-[13px] font-bold text-accent">{t('landing.cities.sample')} <ChevronRight className="w-3.5 h-3.5" /></AppLink>
          </div>
        </div>
      </section>

      {/* Close — where Routte is going next */}
      <section className="max-w-6xl mx-auto px-5 pb-20">
        <div className="relative rounded-3xl overflow-hidden border border-border bg-card">
          <div className="absolute inset-0 noise opacity-40" />
          <div className="relative p-8 md:p-14 text-center">
            <p className="font-display font-bold tracking-tight leading-[1.05] text-4xl md:text-6xl text-balance">
              <span className="block">{t('landing.k.close1')}</span>
              <span className="block font-serif-editorial italic font-normal text-accent">{t('landing.k.close2')}</span>
            </p>
            <h2 className="mt-6 text-lg md:text-xl font-display font-bold text-balance">{t('landing.coming.title')}</h2>
            <p className="mt-3 text-sm text-muted-foreground max-w-md mx-auto">{t('landing.coming.body')}</p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50">
        <div className="max-w-6xl mx-auto px-5 pt-6"><OperatorBlock className="text-center sm:text-left" /></div>
        <div className="max-w-6xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-center sm:text-left">
            <span className="font-logo text-sm">ROUTTE</span>
            <p className="text-[11px] text-muted-foreground mt-0.5"><ThaiSafe text={t('site.descriptor')} /></p>
          </div>
          <div className="flex items-center gap-5 text-[13px] text-muted-foreground flex-wrap justify-center">
            <a href={BUSINESS} className="hover:text-foreground">{t('landing.nav.business')}</a>
            <Link to="/app" className="hover:text-foreground">{t('getapp.nav')}</Link>
            <Link to="/how-routte-chooses" className="hover:text-foreground">{t('howChooses.link')}</Link>
            <Link to="/support" className="hover:text-foreground">{t('legal.support.title')}</Link>
            <Link to="/privacy" className="hover:text-foreground">{t('landing.footer.privacy')}</Link>
            <Link to="/terms" className="hover:text-foreground">{t('landing.footer.terms')}</Link>
          </div>
          <span className="text-[11px] text-muted-foreground">{t('landing.footer.rights')}</span>
        </div>
        {/* ODbL: place outlines (name, position, hours) start from OSM; photos,
            travel times and thin-area top-ups come from Google (see /privacy). */}
        <p className="max-w-6xl mx-auto px-5 pb-6 text-[10px] text-muted-foreground/70 text-center sm:text-left">
          {t('common.osm')} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline hover:text-foreground">© OpenStreetMap contributors</a>
          {' · '}{t('site.googleCredit')}
        </p>
      </footer>
    </div>
  );
};

export default Landing;
