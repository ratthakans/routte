// Standalone landing for Stripe Checkout redirects. Stripe requires an https
// return URL, but the in-app browser (native) and the app-only wall make the
// real /profile etc. unusable as a return target — this page is web-safe (it's
// in WEB_OK), shows a friendly result, and the native app closes the sheet +
// refetches on `browserFinished`, so nothing here needs the app session.
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import PageMeta from '@/components/seo/PageMeta';

// On a phone this page sits in the in-app browser over Routte: the app's own
// scheme brings the app forward. Anywhere else, routte.to.
const isPhone = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

export default function PayReturn() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const status = params.get('status') === 'cancel' ? 'cancel' : 'ok';
  const title = status === 'cancel' ? t('site.pay.cancelTitle') : t('site.pay.okTitle');
  const sub = status === 'cancel' ? t('site.pay.cancelSub') : t('site.pay.okSub');

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-6 safe-area-top">
      <PageMeta path="/pay-return" title={`${title} | Routte`} description={sub} noindex />
      <div className="w-full max-w-sm text-center flex flex-col items-center gap-5">
        <div
          className={`w-16 h-16 rounded-2xl flex items-center justify-center text-3xl ${
            status === 'ok' ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'
          }`}
          aria-hidden
        >
          {status === 'ok' ? '✓' : '×'}
        </div>
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl font-display font-bold text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">{sub}</p>
        </div>
        <a
          href={isPhone() ? 'routte://home' : '/'}
          className="w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center justify-center"
        >
          {t('site.pay.back')}
        </a>
        <p className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground/60">
          {t('site.pay.secure')}
        </p>
      </div>
    </div>
  );
}
