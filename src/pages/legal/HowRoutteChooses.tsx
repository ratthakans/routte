import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import PageMeta, { WebLangContext } from '@/components/seo/PageMeta';
import { useContext } from 'react';
import { AI_PRODUCT } from '@/web/flags';
import { ArrowLeft, Check, X, Users, Wallet, BookOpen } from 'lucide-react';

// The public rule for how places are chosen — what counts, what never does,
// how guests are spread, where Routte's money comes from. Linked from the app,
// the venue app and routte.to. If the engine changes, this page changes with it
// (supabase/functions/generate-route: rank + routte_exposure).

const List = ({ items, yes }: { items: string[]; yes: boolean }) => (
  <ul className="space-y-2">
    {items.map((s) => (
      <li key={s} className="flex items-start gap-2.5 text-[14px] leading-relaxed text-foreground/90">
        <span className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${yes ? 'bg-accent/15 text-accent' : 'bg-muted text-muted-foreground'}`}>
          {yes ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
        </span>
        {s}
      </li>
    ))}
  </ul>
);

const Section = ({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-border surface-2 p-5">
    <h2 className="flex items-center gap-2 text-[15px] font-display font-bold text-foreground mb-3">
      <span className="text-accent">{icon}</span> {title}
    </h2>
    {children}
  </section>
);

const HowRoutteChooses = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // On the public site only (the member app shows this page too, unchanged): no Pro line while the AI product is cut.
  const cut = useContext(WebLangContext) !== null && !AI_PRODUCT;
  const arr = (k: string) => t(k, { returnObjects: true }) as string[];
  return (
    <div className="min-h-screen bg-background text-foreground safe-area-top">
      <PageMeta noindex={!AI_PRODUCT} path="/how-routte-chooses" title={t('howChooses.metaTitle')} description={t('howChooses.intro')} />
      <div className="mx-auto max-w-2xl px-5 py-8 pb-16">
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> {t('common.back')}
        </button>

        <p className="text-[11px] font-bold text-accent mb-1">ROUTTE <span className="font-normal text-muted-foreground">· {t('site.descriptor')}</span></p>
        <h1 className="text-3xl font-display font-bold leading-tight mb-2">{t('howChooses.title')}</h1>
        <p className="text-[15px] text-muted-foreground leading-relaxed mb-8">{t('howChooses.intro')}</p>

        <div className="space-y-4">
          <Section icon={<Check className="w-4 h-4" />} title={t('howChooses.countsTitle')}>
            <List items={arr('howChooses.counts')} yes />
          </Section>
          <Section icon={<X className="w-4 h-4" />} title={t('howChooses.neverTitle')}>
            <List items={arr('howChooses.never')} yes={false} />
          </Section>
          <Section icon={<Users className="w-4 h-4" />} title={t('howChooses.spreadTitle')}>
            <List items={arr('howChooses.spread')} yes />
          </Section>
          <Section icon={<BookOpen className="w-4 h-4" />} title={t('howChooses.wordsTitle')}>
            <List items={arr('howChooses.words')} yes />
          </Section>
          <Section icon={<Wallet className="w-4 h-4" />} title={t('howChooses.moneyTitle')}>
            <List items={arr('howChooses.money').filter((line) => !cut || !/\bPro\b/.test(line))} yes />
            <p className="mt-3 text-[13px] text-muted-foreground leading-relaxed">{t('howChooses.moneyNote')}</p>
          </Section>
        </div>

        <p className="mt-8 text-[12px] text-muted-foreground">{t('howChooses.updated')}</p>
      </div>
    </div>
  );
};

export default HowRoutteChooses;
