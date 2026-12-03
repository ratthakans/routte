'use client';
// OTA voucher hand-off. There is no backend that can verify or turn a Klook / GetYourGuide voucher into a wallet yet
// (docs/ota-voucher-contract.md), so this only composes an email to support with the details; nothing is issued.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Mail, TicketCheck } from 'lucide-react';
import PageMeta from '@/components/seo/PageMeta';
import { EMAIL_RE, trackPass } from '@/lib/pass';
import { SUPPORT_EMAIL } from '@/web/operator';
import OperatorBlock from '@/web/OperatorBlock';
import { PassHeader } from './PassChrome';

const PLATFORMS = ['Klook', 'GetYourGuide'] as const;

const VoucherPage = () => {
  const { t } = useTranslation();
  const [platform, setPlatform] = useState<string>('Klook');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [err, setErr] = useState<'code' | 'email' | null>(null);
  const [opened, setOpened] = useState(false);

  const body = () => `Platform: ${platform}\nVoucher code: ${code.trim().slice(0, 80)}\nEmail: ${email.trim().slice(0, 200)}\nRoute: ${typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('route')?.slice(0, 80) ?? '' : ''}`;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 4) { setErr('code'); return; }
    if (!EMAIL_RE.test(email.trim())) { setErr('email'); return; }
    setErr(null);
    trackPass('pass_voucher_request', { platform });
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t('ota.mailSubject', { platform }))}&body=${encodeURIComponent(body())}`;
    setOpened(true);
  };
  const input = 'w-full h-12 px-4 rounded-2xl border border-border surface-2 text-base text-foreground outline-none focus:border-accent';

  return (
    <div className="min-h-dvh bg-background text-foreground pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <PageMeta path="/pass/redeem-voucher" title={t('ota.metaTitle')} description={t('ota.body')} noindex />
      <PassHeader />
      <main className="max-w-xl mx-auto px-5 pt-10">
        <p className="text-xs font-mono-data uppercase tracking-[0.2em] text-accent inline-flex items-center gap-2"><TicketCheck className="w-4 h-4" /> {t('ota.eyebrow')}</p>
        <h1 className="mt-3 text-3xl font-display font-bold leading-tight text-balance">{t('ota.title')}</h1>
        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{t('ota.body')}</p>

        <form onSubmit={submit} className="mt-6 rounded-3xl border border-accent/40 bg-card p-5">
          <label htmlFor="ota-platform" className="block text-sm font-semibold">{t('ota.platform')}</label>
          <select id="ota-platform" value={platform} onChange={(e) => setPlatform(e.target.value)} className={`mt-1.5 ${input}`}>
            {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
            <option value="Other">{t('ota.other')}</option>
          </select>
          <label htmlFor="ota-code" className="mt-3 block text-sm font-semibold">{t('ota.code')}</label>
          <input id="ota-code" autoComplete="off" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value)} placeholder={t('ota.codePh')} maxLength={80} className={`mt-1.5 ${input}`} />
          <label htmlFor="ota-email" className="mt-3 block text-sm font-semibold">{t('ota.email')}</label>
          <input id="ota-email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} className={`mt-1.5 ${input}`} />
          {err && <p role="alert" className="mt-3 text-sm text-red-300">{err === 'code' ? t('ota.errCode') : t('pass.err.bad_email')}</p>}
          <button type="submit" className="mt-4 w-full h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold text-base inline-flex items-center justify-center gap-2 glow-accent">
            <Mail className="w-4 h-4" /> {t('ota.cta')}
          </button>
          <p className="mt-3 text-xs text-muted-foreground text-center">{t('ota.note')}</p>
        </form>

        {opened && (
          <div role="status" className="mt-4 rounded-2xl border border-border surface-2 p-4 text-sm">
            <p>{t('ota.opened')}</p>
            <p className="mt-2 text-muted-foreground">{t('ota.fallback')} <a href={`mailto:${SUPPORT_EMAIL}`} className="text-accent underline">{SUPPORT_EMAIL}</a></p>
            <pre className="mt-2 whitespace-pre-wrap rounded-xl border border-border p-3 text-xs text-muted-foreground select-all">{body()}</pre>
          </div>
        )}
        <OperatorBlock className="mt-8" />
      </main>
    </div>
  );
};

export default VoucherPage;
