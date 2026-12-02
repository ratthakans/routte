import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Store, Loader2, Eye, EyeOff, MailCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getMyVenues } from '@/lib/merchant';
import { errorText } from './errors';
import { resetRedirect } from './resetRedirect';

type Mode = 'signin' | 'signup' | 'reset' | 'checkEmail';

const inputCls = 'w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40';
const labelCls = 'text-xs font-mono-data uppercase tracking-wider text-muted-foreground';

const MerchantLogin = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  // Arriving from a "Register your business" CTA (business type picked on the
  // landing) means they're a new partner — default to Create account, not Sign in.
  const [mode, setMode] = useState<Mode>(() => {
    try { return sessionStorage.getItem('routte_biz_type') ? 'signup' : 'signin'; } catch { return 'signin'; }
  });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        try {
          const venues = await getMyVenues(data.session.user.id);
          navigate(venues.length ? '/' : '/register', { replace: true });
        } catch { /* offline — stay on the form */ }
      }
    });
  }, [navigate]);

  const switchMode = (m: Mode) => { setMode(m); setError(null); setNotice(null); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'reset') {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: resetRedirect() });
        if (err) throw err;
        // Same screen whether or not the address has an account — it must not
        // reveal which emails are registered.
        navigate('/reset', { state: { email: email.trim() } });
        return;
      }
      if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({ email: email.trim(), password });
        if (err) throw err;
        // If email confirmation is required there's no session yet.
        if (!data.session) { setMode('checkEmail'); return; }
        navigate('/register', { replace: true });
        return;
      }
      const { data, error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (err) throw err;
      const venues = await getMyVenues(data.user!.id);
      // No approved venue yet → send them to register/claim one (free).
      navigate(venues.length ? '/' : '/register', { replace: true });
    } catch (err) {
      setError(errorText(t, err, mode === 'signup' ? 'merchant.login.signUpFailed' : mode === 'reset' ? 'merchant.errors.generic' : 'merchant.login.signInFailed'));
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setLoading(true); setError(null); setNotice(null);
    const { error: err } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
    setLoading(false);
    if (err) setError(errorText(t, err)); else setNotice(t('merchant.login.resent'));
  };

  const header = (
    <div className="flex flex-col items-center gap-3 mb-8">
      <div className="w-12 h-12 rounded-xl bg-gradient-accent flex items-center justify-center shadow-lg shadow-accent/25">
        <Store className="w-6 h-6 text-accent-foreground" />
      </div>
      <div className="text-center">
        <div className="font-logo text-lg tracking-[0.3em]">ROUTTE</div>
        <div className="text-xs font-mono-data uppercase tracking-[0.25em] text-muted-foreground mt-1">
          {t('merchant.common.merchant')}
        </div>
      </div>
    </div>
  );

  if (mode === 'checkEmail') {
    return (
      <div className="min-h-screen w-full bg-background safe-area-top flex items-center justify-center px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-sm text-center">
          {header}
          <div className="p-5 rounded-2xl border hairline bg-card/40 backdrop-blur-md space-y-3">
            <MailCheck className="w-10 h-10 text-accent mx-auto" />
            <h1 className="text-lg font-display font-bold text-foreground">{t('merchant.login.checkEmailTitle')}</h1>
            <p className="text-sm text-muted-foreground">{t('merchant.login.checkEmailBody', { email })}</p>
            {error && <p className="text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2">{error}</p>}
            {notice && <p className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">{notice}</p>}
            <button onClick={resend} disabled={loading}
              className="w-full h-12 rounded-xl border border-border text-foreground font-semibold text-sm flex items-center justify-center disabled:opacity-50">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : t('merchant.login.resend')}
            </button>
            <button onClick={() => switchMode('signin')} className="w-full min-h-11 text-sm text-muted-foreground hover:text-foreground">
              {t('merchant.login.backToSignIn')}
            </button>
            <button onClick={() => switchMode('signup')} className="w-full min-h-11 text-xs text-muted-foreground hover:text-foreground">
              {t('merchant.login.wrongEmail')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pwAutocomplete = mode === 'signup' ? 'new-password' : 'current-password';
  return (
    <div className="min-h-screen w-full bg-background safe-area-top flex items-center justify-center px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-sm">
        {header}

        <form onSubmit={submit} className="space-y-3 p-5 rounded-2xl border hairline bg-card/40 backdrop-blur-md">
          {mode === 'reset' && (
            <>
              <h1 className="text-base font-display font-bold text-foreground">{t('merchant.login.resetTitle')}</h1>
              <p className="text-sm text-muted-foreground">{t('merchant.login.resetIntro')}</p>
            </>
          )}
          <div className="space-y-1.5">
            <label htmlFor="m-email" className={labelCls}>{t('merchant.login.email')}</label>
            <input
              id="m-email" name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" enterKeyHint={mode === 'reset' ? 'send' : 'next'}
              className={inputCls}
            />
          </div>
          {mode !== 'reset' && (
            <div className="space-y-1.5">
              <label htmlFor="m-password" className={labelCls}>{t('merchant.login.password')}</label>
              <div className="relative">
                <input
                  id="m-password" name="password" type={showPw ? 'text' : 'password'} required minLength={mode === 'signup' ? 8 : undefined}
                  value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete={pwAutocomplete} autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go"
                  className={`${inputCls} pr-12`}
                />
                <button type="button" onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? t('merchant.common.hidePassword') : t('merchant.common.showPassword')}
                  className="absolute right-0 top-0 h-12 w-12 flex items-center justify-center text-muted-foreground">
                  {showPw ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {mode === 'signup' && <p className="text-xs text-muted-foreground">{t('merchant.login.passwordHint')}</p>}
            </div>
          )}
          {error && (
            <p role="alert" className="text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2">{error}</p>
          )}
          {notice && (
            <p className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">{notice}</p>
          )}
          <button
            type="submit" disabled={loading}
            className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : mode === 'reset' ? t('merchant.login.resetSend') : mode === 'signup' ? t('merchant.common.createAccount') : t('merchant.common.signIn')}
          </button>
          {mode === 'signin' && (
            <button type="button" onClick={() => switchMode('reset')}
              className="w-full min-h-11 text-center text-sm text-accent font-semibold">
              {t('merchant.login.forgotPassword')}
            </button>
          )}
          <button
            type="button"
            onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
            className="w-full min-h-11 text-center text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            {mode === 'signin' ? t('merchant.login.newHere') : t('merchant.login.alreadyHaveAccount')}
          </button>
        </form>
        <p className="text-xs text-muted-foreground text-center mt-4">
          {mode === 'signup'
            ? t('merchant.login.afterCreating')
            : mode === 'reset' ? '' : t('merchant.login.signInLinked')}
        </p>
      </div>
    </div>
  );
};

export default MerchantLogin;
