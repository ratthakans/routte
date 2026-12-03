'use client';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Mail, CreditCard, MapPin, UserX, KeyRound } from 'lucide-react';
import ResendLinkForm from '@/views/pass/ResendLinkForm';
import { SUPPORT_EMAIL } from '@/web/operator';
import OperatorBlock from '@/web/OperatorBlock';
import PageMeta from '@/components/seo/PageMeta';

// Public support page — the App Store "Support URL" points here, so it must
// work signed-out on the open web (listed in WEB_OK) and load standalone.
const Row = ({ icon, title, body }: { icon: React.ReactNode; title: string; body: React.ReactNode }) => (
  <div className="flex items-start gap-3 rounded-2xl border border-border surface-2 p-4">
    <div className="w-9 h-9 rounded-xl bg-accent/12 text-accent flex items-center justify-center shrink-0">{icon}</div>
    <div className="min-w-0">
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <div className="text-[13px] text-muted-foreground leading-relaxed mt-0.5">{body}</div>
    </div>
  </div>
);

const Support = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground safe-area-top">
      <PageMeta path="/support" title={`${t('legal.support.title')} | Routte`} description={t('site.meta.supportDesc')} />
      <div className="mx-auto max-w-2xl px-5 py-8">
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> {t('common.back')}
        </button>

        <h1 className="text-2xl font-display font-bold mb-1">{t('legal.support.title')}</h1>
        <p className="text-sm text-muted-foreground mb-8">
          {t('legal.support.intro')}
        </p>

        <a
          href={`mailto:${SUPPORT_EMAIL}?subject=ROUTTE%20support`}
          className="flex items-center justify-center gap-2 w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm mb-8"
        >
          <Mail className="w-4 h-4" /> {t('legal.support.email')}
        </a>

        <div className="space-y-3">
          <Row
            icon={<KeyRound className="w-4 h-4" />}
            title={t('legal.support.lostTitle')}
            body={<><p className="mb-3">{t('legal.support.lostBody')}</p><ResendLinkForm /></>}
          />
          <Row
            icon={<CreditCard className="w-4 h-4" />}
            title={t('legal.support.payTitle')}
            body={<>{t('legal.support.payBody')} <Link to="/terms#refunds" className="text-accent underline underline-offset-2">{t('pass.sales.readTerms')}</Link></>}
          />
          <Row
            icon={<MapPin className="w-4 h-4" />}
            title={t('legal.support.placeTitle')}
            body={t('legal.support.placeBody')}
          />
          <Row
            icon={<UserX className="w-4 h-4" />}
            title={t('legal.support.accountTitle')}
            body={t('legal.support.accountBody')}
          />
        </div>

        <p className="text-xs text-muted-foreground mt-8">
          {t('legal.support.seeAlso')}{' '}
          <Link to="/privacy" className="text-accent underline underline-offset-2">{t('legal.privacy.title')}</Link>
          {' · '}
          <Link to="/terms" className="text-accent underline underline-offset-2">{t('legal.terms.title')}</Link>
        </p>
        <OperatorBlock className="mt-6" />
      </div>
    </div>
  );
};

export default Support;
