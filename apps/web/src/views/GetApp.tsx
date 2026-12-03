'use client';
import { QRCodeSVG } from 'qrcode.react';
import { useTranslation } from 'react-i18next';
import { Apple, ArrowRight, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { setLanguage } from '@/i18n';
import { useWeb } from '@/compat/context';
import PageMeta from '@/components/seo/PageMeta';
import { APP_STORE_URL } from '@/web/appStore';
import { APP_LIVE } from '@/web/flags';

/** /th/app, /en/app — the download page. Phones go straight to the App Store; desktop visitors get a QR. */
const GetApp = () => {
  const { t } = useTranslation();
  const { lang } = useWeb();
  return (
    <div className="min-h-dvh bg-background text-foreground overflow-x-hidden">
      <PageMeta path="/app" title={t('getapp.metaTitle')} description={t('getapp.metaDesc')} noindex={!APP_LIVE} />
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-background/70 border-b border-border/50 safe-area-top">
        <div className="max-w-5xl mx-auto flex items-center justify-between px-5 h-14">
          <Link to="/" className="font-logo text-lg">ROUTTE</Link>
          <div className="flex items-center gap-0.5 p-0.5 rounded-full border border-border surface-2">
            {(['th', 'en'] as const).map((l) => (
              <button key={l} onClick={() => setLanguage(l)} aria-pressed={lang === l}
                className={`px-3 h-9 rounded-full text-xs font-bold transition-colors ${lang === l ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground'}`}>
                {l === 'th' ? 'ไทย' : 'EN'}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 pt-12 md:pt-20 pb-20">
        <div className="grid md:grid-cols-[1.2fr_1fr] gap-10 md:gap-16 items-center">
          <div>
            <p className="text-xs font-mono-data uppercase tracking-[0.24em] text-accent">{t('getapp.eyebrow')}</p>
            <h1 className={`mt-4 text-[40px] md:text-6xl font-display font-bold tracking-tight text-balance ${lang === 'th' ? 'leading-[1.25]' : 'leading-[1.05]'}`}>{t('getapp.title')}</h1>
            <p className="mt-5 text-base md:text-lg text-muted-foreground leading-relaxed max-w-xl">{APP_LIVE ? t('getapp.body') : t('getapp.bodySoon')}</p>

            <div className="mt-8 flex flex-col items-start gap-4">
              {APP_LIVE ? (
                <>
              {/* TODO(design): swap for Apple's official localized "Download on the App Store" badge artwork. */}
                <a href={APP_STORE_URL} className="h-14 px-6 rounded-2xl bg-foreground text-background font-display font-bold inline-flex items-center gap-3 active:scale-[0.98] transition-transform" aria-label={t('getapp.appStore')}>
                  <Apple className="w-6 h-6" /> <span className="leading-tight text-left">{t('getapp.appStore')}</span>
                </a>
                </>
              ) : (
                <p className="inline-flex items-center gap-2 text-sm font-semibold"><Apple className="w-4 h-4 text-accent" /> {t('getapp.soonBadge')}</p>
              )}
              <p className="inline-flex items-center gap-2 text-sm text-muted-foreground"><Play className="w-4 h-4" /> {t('getapp.android')}</p>
            </div>
          </div>

          {/* Desktop only: a phone is already holding the badge above. */}
          {APP_LIVE && <div className="hidden md:flex flex-col items-center text-center rounded-3xl border border-border bg-card p-8">
            <div className="rounded-2xl bg-white p-4"><QRCodeSVG value={APP_STORE_URL} size={200} level="M" /></div>
            <p className="mt-5 font-display font-bold">{t('getapp.scanTitle')}</p>
            <p className="mt-1 text-sm text-muted-foreground max-w-[18rem]">{t('getapp.scanBody')}</p>
          </div>}
        </div>

        <section className="mt-14 rounded-3xl border border-border surface-2 p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div>
            <h2 className="font-display font-bold text-xl">{t('getapp.webTitle')}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground max-w-xl leading-relaxed">{t('getapp.webBody')}</p>
          </div>
          <Link to="/" className="shrink-0 inline-flex items-center gap-2 h-12 px-5 rounded-full border border-border text-sm font-semibold hover:border-accent/40 transition-colors">{t('getapp.webCta')} <ArrowRight className="w-4 h-4" /></Link>
        </section>
      </main>
    </div>
  );
};

export default GetApp;
