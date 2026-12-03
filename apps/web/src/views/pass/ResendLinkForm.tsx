'use client';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EMAIL_RE, resendPassLink, type PassErrorCode } from '@/lib/pass';
import { RESEND_LINK } from '@/web/flags';
import { SUPPORT_EMAIL } from '@/web/operator';

/** "I lost my pass link". With the pass_resend_link RPC deployed (NEXT_PUBLIC_RESEND_LINK=on) it is a form; before that, an email address to write to. */
export default function ResendLinkForm() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [err, setErr] = useState<PassErrorCode | null>(null);

  if (!RESEND_LINK) {
    return <p className="text-sm text-muted-foreground">{t('pass.lost.write')} <a href={`mailto:${SUPPORT_EMAIL}`} className="text-accent underline underline-offset-2">{SUPPORT_EMAIL}</a></p>;
  }
  if (state === 'done') return <p role="status" className="text-sm font-semibold text-foreground">{t('pass.lost.done')}</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === 'busy') return;
    if (!EMAIL_RE.test(email.trim())) { setErr('bad_email'); return; }
    setState('busy'); setErr(null);
    const r = await resendPassLink(email);
    if (r.ok) setState('done'); else { setState('idle'); setErr(r.code ?? 'unknown'); }
  };
  return (
    <form onSubmit={submit} className="space-y-2.5">
      <p className="text-sm text-muted-foreground">{t('pass.lost.body')}</p>
      <label htmlFor="resend-email" className="sr-only">{t('pass.sales.emailLabel')}</label>
      <input id="resend-email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('pass.sales.emailPh')} maxLength={200}
        className="w-full h-12 px-4 rounded-2xl border border-border surface-2 text-base text-foreground outline-none focus:border-accent" />
      {err && <p role="alert" className="text-sm text-red-300">{t(`pass.err.${err}`)}</p>}
      <button type="submit" disabled={state === 'busy'} className="w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60">
        {state === 'busy' && <Loader2 className="w-4 h-4 animate-spin" />} {t('pass.lost.cta')}
      </button>
    </form>
  );
}
