import { useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { QrCode, TrendingUp, Check, ArrowRight, Store, Users, Ticket, MapPin, UtensilsCrossed, BookOpen, Radio, Ban, Wrench, Minus, Plus, ChevronRight } from 'lucide-react';
import heroImg from '@/assets/hero-home-new.webp';
// A real counter with a real person behind it. The member landing dropped its
// CSS mockups for photography for the same reason: a drawn box reads as a
// placeholder no matter how neatly it is drawn.
import venueImg from '@/assets/stop-coffee.webp';

const TYPES = [
  { id: 'activity', icon: Ticket },
  { id: 'place', icon: MapPin },
  { id: 'restaurant', icon: UtensilsCrossed },
] as const;

// The four things a venue does in the app, in the order it does them.
const HOW = [
  { id: 'story', icon: BookOpen },
  { id: 'update', icon: Radio },
  { id: 'scan', icon: QrCode },
  { id: 'grow', icon: TrendingUp },
] as const;

// There are no paid packages. Verified (฿290) and Featured (฿990) sold
// "priority in route picks" and "sponsored placement" — the one thing a
// product that says "Routte understands experience" cannot sell. Nobody had
// bought either when they were removed.
// Paid tools (Routte for Venues) are coming, but never reach: copy for the two
// cards that changed with the launch keynote lives in site.partner.*.
const DEAL = [
  { id: 'free', icon: Store, title: 'merchant.landing.deal.free.title', body: 'merchant.landing.deal.free.body' },
  { id: 'nothingToBuy', icon: Ban, title: 'site.business.nothingTitle', body: 'site.business.nothingBody' },
  { id: 'gp', icon: TrendingUp, title: 'site.business.gpTitle', body: 'site.business.gpBody' },
] as const;

const GP_ROWS = [
  { k: 'delivery', pct: 32, label: '28–32%' },
  { k: 'booking', pct: 25, label: '15–25%' },
  { k: 'routte', pct: 10, label: '10%' },
] as const;

const NEWS = ['story', 'live', 'whoFound'] as const;

const TERMS = ['freeToList', 'storyReview', 'youSetPerk', 'honor', 'fairData', 'billing'] as const;
// Terms whose wording moved to site.business.* (nightly payout, card fees, no-one-buys-position).
const TERM_OVERRIDE: Partial<Record<(typeof TERMS)[number], { t: string; d: string }>> = {
  freeToList: { t: 'site.business.freeT', d: 'site.business.freeD' },
  billing: { t: 'merchant.landing.terms.billing.t', d: 'site.business.billingD' },
};

/** partner.routte.to has no HelmetProvider — set the page's own title and
 *  description directly, and put the app's title back on the way out. */
const useBusinessMeta = (title: string, description: string) => {
  useEffect(() => {
    const prev = document.title;
    document.title = title;
    const set = (attr: 'name' | 'property', key: string, value: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
      el.content = value;
    };
    set('name', 'description', description);
    set('property', 'og:title', title);
    set('property', 'og:description', description);
    set('property', 'og:url', 'https://partner.routte.to/');
    return () => { document.title = prev; };
  }, [title, description]);
};

const BusinessLanding = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  useBusinessMeta(t('site.business.metaTitle'), t('site.business.heroDesc'));
  const start = () => navigate('/login');
  // New merchants land on the type picker — /#register deep-links here too (e.g. from routte.to).
  const goRegister = () => document.getElementById('register')?.scrollIntoView({ behavior: 'smooth' });
  const pick = (type: string) => {
    try { sessionStorage.setItem('routte_biz_type', type); } catch { /* ignore */ }
    navigate('/login');
  };

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      {/* Nav */}
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-5xl mx-auto flex items-center justify-between px-5 h-14">
          <div className="flex items-baseline gap-2">
            <span className="font-logo text-lg">ROUTTE</span>
            <span className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('merchant.landing.forBusiness')}</span>
          </div>
          <div className="flex items-center gap-1">
            <a href="#pricing" className="hidden sm:inline px-3 py-2 text-[13px] text-muted-foreground hover:text-foreground transition-colors">{t('merchant.landing.dealNav')}</a>
            <a href="#terms" className="hidden sm:inline px-3 py-2 text-[13px] text-muted-foreground hover:text-foreground transition-colors">{t('merchant.landing.termsNav')}</a>
            <button onClick={start} className="ml-1 px-4 h-9 rounded-full bg-gradient-accent text-accent-foreground text-[13px] font-bold flex items-center gap-1.5">
              {t('merchant.common.signIn')} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="absolute inset-0">
          <img src={heroImg} alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-b from-background/70 via-background/50 to-background" />
        </div>
        <div className="relative max-w-5xl mx-auto px-5 pt-16 pb-20 md:pt-28 md:pb-28">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent border border-accent/30 bg-accent/10 rounded-full px-3 py-1">
              <Users className="w-3 h-3" /> {t('merchant.landing.heroBadge')}
            </div>
            <h1 className="mt-5 text-3xl md:text-5xl font-display font-bold leading-[1.05] tracking-tight text-balance">
              {t('merchant.landing.heroTitle')}
            </h1>
            <p className="mt-4 text-base md:text-lg text-muted-foreground max-w-lg">
              {t('site.business.heroDesc')}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button onClick={goRegister} className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center gap-2 glow-accent active:scale-[0.98] transition-transform">
                <Store className="w-4 h-4" /> {t('merchant.landing.listFree')}
              </button>
              <a href="#pricing" className="h-[52px] px-6 rounded-2xl border border-border surface-2 font-bold text-sm flex items-center">{t('merchant.landing.seeDeal')}</a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Register — pick your business type */}
      <section id="register" className="max-w-5xl mx-auto px-5 -mt-10 relative z-10 scroll-mt-20">
        <div className="rounded-3xl border border-border surface-2 p-6 md:p-8 shadow-elevated">
          <p className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('merchant.landing.registerYourBusiness')}</p>
          <h2 className="mt-2 text-xl md:text-2xl font-display font-bold">{t('merchant.landing.whatKind')}</h2>
          <div className="mt-5 grid sm:grid-cols-3 gap-3">
            {TYPES.map((type) => (
              <button key={type.id} onClick={() => pick(type.id)}
                className="text-left rounded-2xl border border-border bg-card p-4 hover:border-accent/50 transition-colors active:scale-[0.99]">
                <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center mb-3"><type.icon className="w-5 h-5" /></div>
                <p className="text-base font-display font-bold text-foreground">{t('merchant.landing.types.' + type.id + '.label')}</p>
                <p className="text-[12px] text-muted-foreground mt-0.5">{t('merchant.landing.types.' + type.id + '.blurb')}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-bold text-accent">{t('merchant.landing.register')} <ArrowRight className="w-3.5 h-3.5" /></span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-[12px] text-muted-foreground">{t('merchant.landing.alreadyRegistered')} <button onClick={start} className="text-accent font-bold">{t('merchant.common.signInArrow')}</button></p>
        </div>
      </section>

      {/* How it works */}
      <section className="max-w-5xl mx-auto px-5 py-16 md:py-20">
        <h2 className="text-2xl md:text-3xl font-display font-bold mb-6">{t('merchant.landing.howItWorks')}</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {HOW.map((h, i) => (
            <motion.div key={h.id} initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }}
              className="rounded-3xl border border-border surface-2 p-6">
              <div className="w-11 h-11 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center"><h.icon className="w-5 h-5" /></div>
              <div className="mt-4 flex items-center gap-2">
                <span className="text-[11px] font-mono-data text-accent">0{i + 1}</span>
                <h3 className="text-lg font-display font-bold">{t('merchant.landing.how.' + h.id + '.title')}</h3>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{t('merchant.landing.how.' + h.id + '.body')}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Scan-to-pay — get paid through Routte */}
      <section className="max-w-5xl mx-auto px-5 pb-16">
        <div className="rounded-3xl border border-accent/30 bg-gradient-to-br from-accent/12 to-transparent p-8 md:p-12 grid md:grid-cols-[1.4fr_1fr] gap-8 items-center">
          <div>
            <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('merchant.landing.getPaidEyebrow')}</div>
            <h2 className="mt-3 text-2xl md:text-3xl font-display font-bold">{t('merchant.landing.passportWallet')}</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
              {t('site.business.getPaidBody')}
            </p>
          </div>
          <div className="flex items-center justify-center">
            <div className="w-full max-w-[15rem] aspect-square rounded-3xl overflow-hidden border border-border relative">
              <img src={venueImg} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async" />
              {/* Scrim so the badge stays readable whatever the photo does. The
                  badge sits inside the frame now — the old one hung off the
                  bottom edge, which overflow-hidden would clip. */}
              <div className="absolute inset-0 bg-gradient-to-t from-background via-background/20 to-transparent" />
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap px-3 py-1 rounded-full bg-gradient-accent text-accent-foreground text-[11px] font-bold">{t('merchant.landing.scanChargePaid')}</span>
            </div>
          </div>
        </div>
      </section>

      {/* The deal — free to join, nothing to buy, 10% only on bills paid through Routte.
          Kept at #pricing so links already out in the world still land here. */}
      <section id="pricing" className="max-w-5xl mx-auto px-5 pb-20 scroll-mt-16">
        <div className="text-center mb-8">
          <h2 className="text-2xl md:text-3xl font-display font-bold">{t('merchant.landing.dealTitle')}</h2>
          <p className="text-sm text-muted-foreground mt-2 max-w-xl mx-auto">{t('merchant.landing.dealSub')}</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3 items-stretch">
          {DEAL.map((d) => (
            <div key={d.id} className={`rounded-3xl border p-6 ${d.id === 'gp' ? 'border-accent/60 bg-gradient-to-br from-accent/10 to-transparent' : 'border-border bg-card'}`}>
              <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center"><d.icon className="w-5 h-5" /></div>
              <p className="mt-4 text-3xl font-display font-bold tabular-nums">{t('merchant.landing.deal.' + d.id + '.big')}</p>
              <h3 className="mt-1 text-base font-display font-bold">{t(d.title)}</h3>
              <p className="mt-2 text-[13px] text-muted-foreground leading-relaxed">{t(d.body)}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 rounded-3xl border border-border bg-card p-6">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('landing.k.bill')}</p>
          <div className="mt-3 flex gap-1.5 h-20 md:h-24">
            <div className="rounded-2xl bg-gradient-accent text-accent-foreground p-3.5 flex flex-col justify-between" style={{ flex: 90 }}>
              <span className="text-[12px] font-semibold">{t('landing.k.venueGets')} · {t('landing.k.venueWhen')}</span>
              <span className="font-display font-bold text-3xl md:text-4xl tabular-nums leading-none">฿90</span>
            </div>
            <div className="rounded-2xl bg-foreground text-background p-2.5 flex flex-col justify-between min-w-[64px]" style={{ flex: 10 }}>
              <span className="text-[11px] font-semibold">Routte</span>
              <span className="font-display font-bold text-xl tabular-nums leading-none">฿10</span>
            </div>
          </div>
          <ul className="mt-4 grid sm:grid-cols-3 gap-2">
            {(['routteIncl', 'fullPrice', 'noFee'] as const).map((k) => (
              <li key={k} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                <Check className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {t(`landing.k.${k}`)}
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-6 rounded-3xl border border-border surface-2 p-6">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('landing.gp.title')}</p>
          <div className="mt-4 space-y-3">
            {GP_ROWS.map((r) => (
              <div key={r.k}>
                <div className="flex items-baseline justify-between text-[13px]">
                  <span className={r.k === 'routte' ? 'font-display font-bold text-foreground' : 'text-muted-foreground'}>{t('landing.gp.' + r.k)}</span>
                  <span className={`font-mono-data ${r.k === 'routte' ? 'text-accent font-bold' : 'text-foreground'}`}>{r.label}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-background overflow-hidden">
                  <div className={`h-full rounded-full ${r.k === 'routte' ? 'bg-gradient-accent' : 'bg-muted-foreground/40'}`} style={{ width: `${(r.pct / 32) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11px] text-muted-foreground leading-relaxed">{t('landing.gp.note')}</p>
        </div>
        <div className="mt-6 text-center">
          <button onClick={goRegister} className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2 active:scale-[0.98] transition-transform">
            <Store className="w-4 h-4" /> {t('merchant.landing.listFree')}
          </button>
        </div>
      </section>

      {/* Your own limit — free for every venue (keynote: principle 01) */}
      <section className="max-w-5xl mx-auto px-5 pb-16">
        <div className="rounded-3xl border border-border surface-2 p-6 md:p-10 grid md:grid-cols-[1.3fr_1fr] gap-8 items-center">
          <div>
            <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('site.business.capEyebrow')}</div>
            <h2 className="mt-2 text-2xl md:text-3xl font-display font-bold">{t('site.business.capTitle')}</h2>
            <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">{t('site.business.capBody')}</p>
            <p className="mt-4 text-[13px] text-muted-foreground leading-relaxed">{t('site.business.rotate')}</p>
            <a href="https://routte.to/how-routte-chooses" className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-accent">
              {t('howChooses.link')} <ChevronRight className="w-3.5 h-3.5" />
            </a>
          </div>
          {/* An illustration of the control in the venue app, not a form. */}
          <div aria-hidden className="rounded-2xl border border-border bg-card p-5">
            <p className="text-[13px] font-semibold text-foreground">{t('site.business.capQ')}</p>
            <div className="mt-4 flex items-center justify-between">
              <span className="w-11 h-11 rounded-full border border-border flex items-center justify-center"><Minus className="w-4 h-4" /></span>
              <span className="font-display font-bold text-5xl tabular-nums">20</span>
              <span className="w-11 h-11 rounded-full border border-border flex items-center justify-center"><Plus className="w-4 h-4" /></span>
            </div>
            <div className="mt-4 h-11 rounded-2xl border border-accent/50 text-accent text-sm font-bold flex items-center justify-center">{t('site.business.capPause')}</div>
          </div>
        </div>
      </section>

      {/* Money buys tools, never people — and the tools are still coming */}
      <section className="max-w-5xl mx-auto px-5 pb-16">
        <p className="text-center font-display font-bold text-3xl md:text-5xl text-balance leading-tight">{t('site.business.line')}</p>
        <div className="mt-8 rounded-3xl border border-border bg-card p-6 md:p-10">
          <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('landing.tools.eyebrow')}</div>
          <h3 className="mt-2 text-2xl md:text-3xl font-display font-bold">{t('landing.tools.title')}</h3>
          <ul className="mt-5 grid sm:grid-cols-2 gap-3">
            {(['t1', 't2', 't3', 't4'] as const).map((k) => (
              <li key={k} className="flex items-start gap-2 text-[13px] text-muted-foreground leading-relaxed">
                <Wrench className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" /> {t(`landing.tools.${k}`)}
              </li>
            ))}
          </ul>
          <p className="mt-5 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-[13px] font-semibold text-foreground">{t('landing.tools.note')}</p>
        </div>
      </section>

      {/* Partner updates */}
      <section className="max-w-5xl mx-auto px-5 pb-16">
        <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('merchant.landing.partnerUpdates')}</div>
        <h2 className="mt-2 text-2xl md:text-3xl font-display font-bold">{t('merchant.landing.whatsNew')}</h2>
        <div className="mt-6 grid md:grid-cols-3 gap-4">
          {NEWS.map((n) => (
            <div key={n} className="rounded-2xl border border-border surface-2 p-5">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-accent bg-accent/12 border border-accent/25 rounded-full px-2 py-0.5">{t('merchant.landing.news.' + n + '.tag')}</span>
                <span className="text-[11px] font-mono-data text-muted-foreground">{t('merchant.landing.news.' + n + '.date')}</span>
              </div>
              <h3 className="mt-3 text-base font-display font-bold">{t('merchant.landing.news.' + n + '.title')}</h3>
              <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{t('merchant.landing.news.' + n + '.body')}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Partner terms */}
      <section id="terms" className="max-w-5xl mx-auto px-5 pb-20 scroll-mt-16">
        <div className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('merchant.landing.partnerTerms')}</div>
        <h2 className="mt-2 text-2xl md:text-3xl font-display font-bold">{t('merchant.landing.dealPlainTerms')}</h2>
        <div className="mt-6 rounded-3xl border border-border surface-2 divide-y divide-border/60 overflow-hidden">
          {TERMS.map((term) => (
            <div key={term} className="p-5 flex gap-3">
              <Check className="w-4 h-4 text-accent mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-display font-bold text-foreground">{t(TERM_OVERRIDE[term]?.t ?? 'merchant.landing.terms.' + term + '.t')}</p>
                <p className="text-[13px] text-muted-foreground mt-0.5 leading-relaxed">{t(TERM_OVERRIDE[term]?.d ?? 'merchant.landing.terms.' + term + '.d')}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[12px] text-muted-foreground">{t('merchant.landing.questions')} <a href="mailto:partners@routte.to" className="text-accent font-bold">partners@routte.to</a></p>
      </section>

      {/* Footer */}
      <footer className="border-t border-border/50">
        <div className="max-w-5xl mx-auto px-5 py-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="font-logo text-sm">ROUTTE <span className="text-[10px] font-mono-data text-muted-foreground">{t('merchant.landing.forBusiness')}</span></span>
          <div className="flex items-center gap-4 text-[13px]">
            <a href="#terms" className="text-muted-foreground hover:text-foreground">{t('merchant.landing.termsNav')}</a>
            <button onClick={start} className="text-accent font-bold">{t('merchant.common.signInArrow')}</button>
          </div>
          <span className="text-[11px] text-muted-foreground">© 2026 Routte · {t('site.descriptor')}</span>
        </div>
      </footer>
    </div>
  );
};

export default BusinessLanding;
