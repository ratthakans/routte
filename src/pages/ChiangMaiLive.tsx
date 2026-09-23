import { useEffect } from 'react';
import { Helmet } from 'react-helmet-async';
import { useTranslation } from 'react-i18next';
import { setLanguage, setDefaultLanguage } from '@/i18n';
import { ArrowRight, MapPin, CalendarDays, Users, Store } from 'lucide-react';
import heroImg from '@/assets/hero-home-new.webp';

// The launch night. Built from the plan in the keynote brief; the programme is
// labelled "subject to change" and the page is noindex and unlinked from the
// landing until the evening is confirmed — invitations can point here first.
const PROGRAMME = ['t1800', 't1900', 't1945', 't2000', 't2015', 't2030', 't2100', 't2130'] as const;
const TIMES: Record<(typeof PROGRAMME)[number], string> = {
  t1800: '18:00', t1900: '19:00', t1945: '19:45', t2000: '20:00',
  t2015: '20:15', t2030: '20:30', t2100: '21:00', t2130: '21:30',
};

const ChiangMaiLive = () => {
  const { t, i18n } = useTranslation();
  useEffect(() => { setDefaultLanguage('th'); }, []);
  const lang = i18n.language === 'th' ? 'th' : 'en';

  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      <Helmet>
        <title>ROUTTE: Chiang Mai, Live</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="description" content={t('live.page.sub')} />
      </Helmet>

      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-4xl mx-auto flex items-center justify-between px-5 h-14">
          <a href="/" className="font-logo text-lg">ROUTTE</a>
          <div className="flex items-center gap-0.5 p-0.5 rounded-full border border-border surface-2">
            {(['th', 'en'] as const).map((lng) => (
              <button key={lng} onClick={() => setLanguage(lng)}
                className={`px-2.5 h-7 rounded-full text-[11px] font-bold transition-colors ${lang === lng ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                {t(`landing.lang.${lng}`)}
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <img src={heroImg} alt="" className="w-full h-full object-cover opacity-40" />
          <div className="absolute inset-0 bg-gradient-to-b from-background/70 via-background/90 to-background" />
        </div>
        <div className="relative max-w-4xl mx-auto px-5 pt-16 pb-14 md:pt-24">
          <p className="inline-flex items-center gap-2 text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">
            <CalendarDays className="w-3.5 h-3.5" /> {t('live.page.when')}
            <span className="opacity-40">·</span>
            <MapPin className="w-3.5 h-3.5" /> {t('live.page.where')}
          </p>
          <h1 className="mt-4 text-4xl md:text-6xl font-display font-bold tracking-tight leading-[1.02]">
            ROUTTE:<br />{t('live.page.title')}
          </h1>
          <p className="mt-5 text-base md:text-lg text-muted-foreground max-w-xl">{t('live.page.sub')}</p>
          <div className="mt-6 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-border surface-2 text-[12px] font-semibold"><Users className="w-3.5 h-3.5 text-accent" /> {t('live.page.invite')}</span>
            <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full border border-border surface-2 text-[12px] font-semibold">{t('live.page.public')}</span>
          </div>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-5 pb-14">
        <h2 className="text-[11px] font-mono-data uppercase tracking-[0.2em] text-accent">{t('live.page.programme')}</h2>
        <ol className="mt-4 rounded-3xl border border-border surface-2 divide-y divide-border overflow-hidden">
          {PROGRAMME.map((k) => (
            <li key={k} className="p-4 md:p-5 flex gap-4">
              <span className="font-mono-data text-sm text-accent w-12 shrink-0">{TIMES[k]}</span>
              <div>
                <p className="font-display font-bold">{t(`live.page.items.${k}.title`)}</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">{t(`live.page.items.${k}.body`)}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[11px] text-muted-foreground">{t('live.page.subjectToChange')}</p>
      </section>

      <section className="max-w-4xl mx-auto px-5 pb-14 grid md:grid-cols-2 gap-4">
        <div className="rounded-3xl border border-border bg-card p-6">
          <Store className="w-5 h-5 text-accent" />
          <h3 className="mt-3 text-lg font-display font-bold">{t('live.page.r10.title')}</h3>
          <p className="mt-1.5 text-sm text-muted-foreground">{t('live.page.r10.body')}</p>
        </div>
        <div className="rounded-3xl border border-border bg-card p-6">
          <Users className="w-5 h-5 text-accent" />
          <h3 className="mt-3 text-lg font-display font-bold">{t('live.page.guides.title')}</h3>
          <p className="mt-1.5 text-sm text-muted-foreground">{t('live.page.guides.body')}</p>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-5 pb-20">
        <div className="rounded-3xl border border-accent/30 bg-gradient-to-br from-accent/12 to-transparent p-6 md:p-10 text-center">
          <h2 className="text-2xl md:text-3xl font-display font-bold">{t('common.tagline')}</h2>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a href="/#routte-100" className="h-[52px] px-6 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center gap-2">
              {t('landing.hero.r100')} <ArrowRight className="w-4 h-4" />
            </a>
            <a href="mailto:partners@routte.to?subject=ROUTTE%3A%20Chiang%20Mai%2C%20Live" className="h-[52px] px-6 rounded-2xl border border-border surface-2 font-bold text-sm inline-flex items-center">
              {t('live.page.partners')}
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};

export default ChiangMaiLive;
