'use client';
// Renders a legal document from the locale files.
//
// The English text is the operative one — it is what the App Store listing
// links to and what a dispute would be read against. The Thai is a convenience
// translation, said so on the page, because a Thai-first app that only explains
// its terms in English is not really explaining them. Both live as structured
// data rather than JSX so the two languages sit side by side and cannot drift.
import { Link, useNavigate } from 'react-router-dom';
import { setLanguage } from '@/i18n';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { SUPPORT_EMAIL, sellerSentence } from '@/web/operator';
import OperatorBlock from '@/web/OperatorBlock';
import PageMeta from '@/components/seo/PageMeta';

interface Block { id?: string; title: string; p?: string[]; ul?: string[] }

const CONTACT = SUPPORT_EMAIL;

/** `{{contact}}` is the only token — an address reads the same in any language. */
const fill = (s: string, seller: string) => s.replace(/\{\{contact\}\}/g, CONTACT).replace(/\{\{seller\}\}/g, seller);

const LegalDoc = ({ doc, backTo = '/' }: { doc: 'terms' | 'privacy'; backTo?: string }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const blocks = t(`legal.${doc}.blocks`, { returnObjects: true }) as Block[];
  const isThai = i18n.language?.startsWith('th');
  const seller = sellerSentence(isThai ? 'th' : 'en');

  return (
    <div className="min-h-screen bg-background text-foreground safe-area-top">
      <PageMeta
        path={`/${doc}`}
        title={`${t(`legal.${doc}.title`)} | Routte`}
        description={t(doc === 'privacy' ? 'site.meta.privacyDesc' : 'site.meta.termsDesc')}
      />
      <div className="mx-auto max-w-2xl px-5 py-8">
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(backTo))}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> {t('common.back')}
        </button>

        <h1 className="text-2xl font-display font-bold mb-1">{t(`legal.${doc}.title`)}</h1>
        <p className="text-xs text-muted-foreground mb-6">{t(`legal.${doc}.updated`, { defaultValue: t('legal.updated') })}</p>

        {isThai && (
          // Standard practice, and the honest thing to say: a translation that
          // has not been through a lawyer should not be the binding text.
          <p className="text-[11px] leading-relaxed text-muted-foreground border border-border rounded-xl p-3 mb-8">
            {t('legal.translationNote')}{' '}
            <button
              onClick={() => setLanguage('en')}
              className="text-accent underline underline-offset-2"
            >
              {t('legal.readEnglish')}
            </button>
          </p>
        )}

        <div className="space-y-6">
          {blocks.map((b) => (
            <section key={b.title} id={b.id} className="space-y-2 scroll-mt-6">
              <h2 className="text-sm font-semibold text-foreground">{b.title}</h2>
              <div className="text-sm text-muted-foreground leading-relaxed space-y-2">
                {b.p?.map((line) => <p key={line}>{fill(line, seller)}</p>)}
                {b.ul && (
                  <ul className="list-disc pl-5 space-y-1">
                    {b.ul.map((line) => <li key={line}>{fill(line, seller)}</li>)}
                  </ul>
                )}
              </div>
            </section>
          ))}
        </div>

        <p className="text-xs text-muted-foreground mt-8">
          {doc === 'terms' ? (
            <Link to="/privacy" className="text-accent underline underline-offset-2">{t('legal.privacy.title')}</Link>
          ) : (
            <Link to="/terms" className="text-accent underline underline-offset-2">{t('legal.terms.title')}</Link>
          )}
          {' · '}
          <Link to="/support" className="text-accent underline underline-offset-2">{t('legal.support.title')}</Link>
        </p>
        <OperatorBlock className="mt-6" />
      </div>
    </div>
  );
};

export default LegalDoc;
