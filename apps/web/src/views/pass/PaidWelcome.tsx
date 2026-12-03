'use client';
// Shown on /pass/w/:token?paid=1 once the order is paid: confirms the payment, says where the link
// went, and helps the guest keep it on their phone (copy the link, add to the home screen).
// There is no "resend email" endpoint in contract v2, so the recovery path is: copy the link
// here, check spam, or write to support.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Copy, MailCheck, Smartphone } from 'lucide-react';
import { shareContent } from '@/shared/lib/share';
import { COMPANY, isTodo } from '@/web/pass/company';

type Platform = 'ios' | 'android' | 'other';

const PaidWelcome = () => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<Platform>('other');
  useEffect(() => {
    const ua = navigator.userAgent;
    setPlatform(/iPhone|iPad|iPod/i.test(ua) ? 'ios' : /Android/i.test(ua) ? 'android' : 'other');
  }, []);

  const link = () => `${window.location.origin}${window.location.pathname}`; // the wallet link without ?paid=1
  const copy = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(link()); ok = true; } catch { ok = await shareContent({ url: link() }); } // no clipboard permission: the share sheet
    if (ok) { setCopied(true); setTimeout(() => setCopied(false), 2500); }
  };

  return (
    <section role="status" className="mt-5 rounded-3xl border border-accent/40 bg-accent/10 p-5">
      <p className="font-display font-bold text-lg inline-flex items-center gap-2"><Check className="w-5 h-5 text-accent" /> {t('pass.wallet.paidTitle')}</p>
      <p className="mt-2 text-sm text-foreground/90 leading-relaxed inline-flex gap-2"><MailCheck className="w-4 h-4 text-accent shrink-0 mt-0.5" /> <span>{t('pass.wallet.paidBody')}</span></p>
      <div className="mt-4 grid gap-2.5">
        <button onClick={copy} className="h-12 rounded-2xl bg-gradient-accent text-accent-foreground text-sm font-bold inline-flex items-center justify-center gap-2">
          {copied ? <><Check className="w-4 h-4" /> {t('pass.wallet.linkCopied')}</> : <><Copy className="w-4 h-4" /> {t('pass.wallet.copyLink')}</>}
        </button>
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="h-12 rounded-2xl border border-border surface-2 text-sm font-bold inline-flex items-center justify-center gap-2">
          <Smartphone className="w-4 h-4 text-accent" /> {t('pass.wallet.addHome')}
        </button>
      </div>
      {open && <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{t(`pass.wallet.addHome_${platform}`)}</p>}
      <p className="mt-4 text-xs text-muted-foreground leading-relaxed">
        {t('pass.wallet.noEmail')}{' '}
        {isTodo(COMPANY.supportEmail) ? COMPANY.supportEmail : <a href={`mailto:${COMPANY.supportEmail}`} className="underline text-accent">{COMPANY.supportEmail}</a>}
      </p>
    </section>
  );
};

export default PaidWelcome;
