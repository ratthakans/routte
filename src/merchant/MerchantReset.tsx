import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Store, Loader2, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { errorText } from './errors';

const inputCls = 'w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40';
const labelCls = 'text-xs font-mono-data uppercase tracking-wider text-muted-foreground';

/**
 * Set a new password. Two ways in:
 *  - the emailed link, which signs the browser in with a recovery session
 *    (Supabase fires PASSWORD_RECOVERY; MerchantApp sends us here), or
 *  - the 6-digit code from the same email, typed in the app — the only path
 *    that works on a phone, where the link opens in Safari and not in the app
 *    that asked for it (PKCE needs the browser that started the reset).
 */
const MerchantReset = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const emailFromState = (useLocation().state as { email?: string } | null)?.email ?? '';
  const [recovery, setRecovery] = useState<boolean | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let live = true;
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && live) setRecovery(true);
    });
    let flagged = false;
    try { flagged = sessionStorage.getItem('routte_recovery') === '1'; } catch { /* ignore */ }
    let timer: ReturnType<typeof setTimeout> | undefined;
    supabase.auth.getSession().then(({ data }) => {
      if (!live) return;
      if (flagged && data.session) { setRecovery(true); return; }
      if (flagged) {
        // The code in the link is still being exchanged for a session.
        timer = setTimeout(() => setRecovery((r) => (r === null ? false : r)), 3000);
        return;
      }
      setRecovery(false);
    });
    return () => { live = false; clearTimeout(timer); sub.subscription.unsubscribe(); };
  }, []);

  const leave = () => {
    try { sessionStorage.removeItem('routte_recovery'); } catch { /* ignore */ }
    navigate('/login', { replace: true });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      if (!recovery) {
        const { error: err } = await supabase.auth.verifyOtp({ email: emailFromState, token: code.trim(), type: 'recovery' });
        if (err) throw err;
      }
      const { error: upErr } = await supabase.auth.updateUser({ password });
      if (upErr) throw upErr;
      try { sessionStorage.removeItem('routte_recovery'); } catch { /* ignore */ }
      // Start clean: sign in again with the new password.
      await supabase.auth.signOut();
      setDone(true);
    } catch (err) {
      setError(errorText(t, err));
    } finally {
      setBusy(false);
    }
  };

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen w-full bg-background safe-area-top flex items-center justify-center px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center gap-3 mb-8">
          <div className="w-12 h-12 rounded-xl bg-gradient-accent flex items-center justify-center shadow-lg shadow-accent/25">
            <Store className="w-6 h-6 text-accent-foreground" />
          </div>
          <div className="font-logo text-lg tracking-[0.3em]">ROUTTE</div>
        </div>
        {children}
      </div>
    </div>
  );

  if (recovery === null) return <div className="min-h-screen bg-background" />;

  if (done) {
    return shell(
      <div className="p-5 rounded-2xl border hairline bg-card/40 text-center space-y-3">
        <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
        <h1 className="text-lg font-display font-bold text-foreground">{t('merchant.login.resetDoneTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('merchant.login.resetDoneBody')}</p>
        <button onClick={leave}
          className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm">{t('merchant.common.signIn')}</button>
      </div>,
    );
  }

  // Neither a recovery session nor an address to verify a code for: the link
  // was old, or the page was opened directly.
  if (!recovery && !emailFromState) {
    return shell(
      <div className="p-5 rounded-2xl border hairline bg-card/40 text-center space-y-3">
        <p className="text-sm text-muted-foreground">{t('merchant.login.resetLinkExpired')}</p>
        <button onClick={leave}
          className="w-full h-12 rounded-xl border border-border text-foreground font-semibold text-sm">{t('merchant.login.backToSignIn')}</button>
      </div>,
    );
  }

  return shell(
    <form onSubmit={submit} className="space-y-3 p-5 rounded-2xl border hairline bg-card/40 backdrop-blur-md">
      <h1 className="text-base font-display font-bold text-foreground">{recovery ? t('merchant.login.resetTitle') : t('merchant.login.resetSentTitle')}</h1>
      {!recovery && <p className="text-sm text-muted-foreground">{t('merchant.login.resetCodeHint')}</p>}
      {!recovery && (
        <div className="space-y-1.5">
          <label htmlFor="m-code" className={labelCls}>{t('merchant.login.resetCode')}</label>
          <input id="m-code" name="one-time-code" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
            inputMode="numeric" autoComplete="one-time-code" enterKeyHint="next" className={`${inputCls} tracking-[0.3em] text-center`} />
        </div>
      )}
      <div className="space-y-1.5">
        <label htmlFor="m-newpw" className={labelCls}>{t('merchant.login.newPassword')}</label>
        <div className="relative">
          <input id="m-newpw" name="password" type={showPw ? 'text' : 'password'} required minLength={8}
            value={password} onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go"
            className={`${inputCls} pr-12`} />
          <button type="button" onClick={() => setShowPw((v) => !v)}
            aria-label={showPw ? t('merchant.common.hidePassword') : t('merchant.common.showPassword')}
            className="absolute right-0 top-0 h-12 w-12 flex items-center justify-center text-muted-foreground">
            {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">{t('merchant.login.passwordHint')}</p>
      </div>
      {error && <p role="alert" className="text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2">{error}</p>}
      <button type="submit" disabled={busy}
        className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : t('merchant.login.resetUpdate')}
      </button>
      <button type="button" onClick={leave} className="w-full min-h-11 text-sm text-muted-foreground">
        {t('merchant.login.backToSignIn')}
      </button>
    </form>,
  );
};

export default MerchantReset;
