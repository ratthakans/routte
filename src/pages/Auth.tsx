import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Loader2, Sparkles, Mail, Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { authRedirectUrl, isNative } from '@/lib/nativeAuth';
import { Browser } from '@capacitor/browser';
import { toast } from 'sonner';
import { track } from '@/lib/analytics';
import { captureRef, redeemStoredRef } from '@/lib/referral';
import heroLogin from '@/assets/hero-login.webp';

const Auth = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [showForm, setShowForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  // Signing up blind is how people end up locked out of an account they just
  // made — let them read what they typed, and make them type it twice.
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Password-recovery mode: a reset link creates a session, so we must catch it
  // and show a set-new-password form instead of bouncing straight to /home.
  //
  // Two ways in, because the two platforms carry the intent differently:
  //  - web: the hash/query the link lands on says `type=recovery`
  //  - native: nothing does. The link is consumed by the deep-link handler,
  //    which exchanges a PKCE code and emits SIGNED_IN — never
  //    PASSWORD_RECOVERY — and the app's own URL stays capacitor://localhost.
  //    So the intent rides in the path instead: routte://auth/recovery.
  // Without the second, a reset link on device signed the member in and dropped
  // them on /home with no way to set the password they came to set.
  const isRecoveryUrl = location.pathname.endsWith('/recovery')
    || /type=recovery/.test(window.location.href);
  const [recovery, setRecovery] = useState(isRecoveryUrl);
  const recoveryRef = useRef(isRecoveryUrl);
  const [newPassword, setNewPassword] = useState('');
  // Typed twice, for the same reason sign-up asks twice: a typo here locks you
  // out of the account you came to recover, and the only way back is another
  // reset email.
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Read before the session-watching effect below, so a link that arrives while
  // this screen is already mounted still suppresses the redirect to /home.
  useEffect(() => {
    if (isRecoveryUrl) { recoveryRef.current = true; setRecovery(true); }
  }, [isRecoveryUrl]);

  useEffect(() => {
    captureRef(window.location.search);
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') { recoveryRef.current = true; setRecovery(true); return; }
      if (session && !recoveryRef.current) navigate('/home', { replace: true });
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session && !recoveryRef.current) navigate('/home', { replace: true });
    });
    return () => sub.subscription.unsubscribe();
  }, [navigate]);

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) { setError(t('auth.passwordTooShort')); return; }
    if (newPassword !== confirmNewPassword) { setError(t('auth.passwordsDontMatch')); return; }
    setLoading(true);
    setError(null);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      toast.success(t('auth.passwordUpdated'));
      recoveryRef.current = false;
      setRecovery(false);
      navigate('/home', { replace: true });
    } catch (err: any) {
      setError(err.message || t('auth.resetFailed'));
    } finally {
      setLoading(false);
    }
  };

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const passwordsMatch = mode === 'login' || confirmPassword === password;
  const canSubmit = !loading && emailValid && password.length >= 6 && passwordsMatch;

  const [confirmSentTo, setConfirmSentTo] = useState<string | null>(null);

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailValid) {
      setError(t('auth.invalidEmail'));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { emailRedirectTo: authRedirectUrl('/home') },
        });
        if (error) throw error;
        // Email confirmation on → no session yet. Show a "check your email"
        // screen instead of navigating into a guarded route that bounces the
        // new user straight back to /auth with the form wiped.
        if (!data.session) {
          setConfirmSentTo(email);
          return;
        }
        track('signup_completed', { method: 'email' });
        redeemStoredRef();
        toast.success(t('auth.accountCreated'));
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      navigate('/home', { replace: true });
    } catch (err: any) {
      const msg = err.message || t('auth.authFailed');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!emailValid) {
      setError(t('auth.enterEmailFirst'));
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        // /auth/recovery, not /auth: on device this path is the only thing that
        // survives the trip through Apple Mail and the PKCE exchange to tell
        // the screen why the member is here.
        redirectTo: authRedirectUrl('/auth/recovery'),
      });
      if (error) throw error;
      toast.success(t('auth.resetSent'));
    } catch (err: any) {
      toast.error(err.message || t('auth.resetFailed'));

    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    try {
      if (isNative()) {
        // Native: get the provider URL and open it in the system browser
        // (Google blocks OAuth inside an app webview). The routte:// deep link
        // in the callback is completed by useDeepLinkAuth.
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: authRedirectUrl('/home'), skipBrowserRedirect: true },
        });
        if (error) throw error;
        if (data?.url) await Browser.open({ url: data.url });
      } else {
        // Web: standard full-page redirect through Supabase.
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: authRedirectUrl('/home') },
        });
        if (error) throw error;
      }
    } catch {
      toast.error(t('auth.googleFailed'));
      setLoading(false);
    } finally {
      // Native opens the system browser and returns here immediately — reset so
      // the button isn't stuck disabled if the user backs out of Google sign-in
      // without completing it. (Web keeps the spinner through its redirect.)
      if (isNative()) setLoading(false);
    }
  };

  // App Store guideline 4.8: an app offering a third-party login service must
  // offer an equivalent that limits collection to name and email and lets the
  // user keep their address private. Sign in with Apple is that equivalent.
  // Same shape as handleGoogle — the Services ID and its return URL point at
  // Supabase, and useDeepLinkAuth completes the routte:// callback on device.
  const handleApple = async () => {
    setLoading(true);
    try {
      if (isNative()) {
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'apple',
          options: { redirectTo: authRedirectUrl('/home'), skipBrowserRedirect: true },
        });
        if (error) throw error;
        if (data?.url) await Browser.open({ url: data.url });
      } else {
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'apple',
          options: { redirectTo: authRedirectUrl('/home') },
        });
        if (error) throw error;
      }
    } catch {
      toast.error(t('auth.appleFailed'));
      setLoading(false);
    } finally {
      if (isNative()) setLoading(false);
    }
  };

  if (confirmSentTo) {
    return (
      <div className="relative flex min-h-dvh flex-col items-center justify-center bg-background px-7 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-sm flex flex-col gap-6 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-accent/12 border border-accent/25 flex items-center justify-center">
            <Mail className="w-6 h-6 text-accent" />
          </div>
          <div className="space-y-2">
            <span className="text-2xl font-extrabold tracking-[0.35em] text-foreground uppercase">Routte</span>
            <h1 className="text-2xl font-display font-bold text-foreground pt-2">{t('auth.checkEmailTitle')}</h1>
            <p className="text-sm text-muted-foreground">{t('auth.checkEmailBody', { email: confirmSentTo })}</p>
          </div>
          <button
            onClick={() => { setConfirmSentTo(null); setMode('login'); }}
            className="mx-auto text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            {t('auth.backToSignIn')}
          </button>
        </div>
      </div>
    );
  }

  if (recovery) {
    return (
      <div className="relative flex min-h-dvh flex-col items-center justify-center bg-background px-7 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="w-full max-w-sm flex flex-col gap-6">
          <div className="text-center space-y-2">
            <span className="text-2xl font-extrabold tracking-[0.35em] text-foreground uppercase">Routte</span>
            <h1 className="text-2xl font-display font-bold text-foreground pt-2">{t('auth.setNewPassword')}</h1>
            <p className="text-sm text-muted-foreground">{t('auth.setNewPasswordHint')}</p>
          </div>
          <form onSubmit={handleSetPassword} className="flex flex-col gap-3">
            <input
              type="password"
              autoFocus
              value={newPassword}
              onChange={(e) => { setNewPassword(e.target.value); setError(null); }}
              placeholder={t('auth.newPassword')}
              className="w-full h-12 rounded-2xl bg-secondary/60 border border-border px-4 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <input
              type="password"
              value={confirmNewPassword}
              onChange={(e) => { setConfirmNewPassword(e.target.value); setError(null); }}
              placeholder={t('auth.confirmPassword')}
              className="w-full h-12 rounded-2xl bg-secondary/60 border border-border px-4 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
            {/* Called out as they type, not on submit: finding out the two
                fields disagree only after tapping the button is the moment
                people give up on a reset. */}
            {confirmNewPassword.length > 0 && confirmNewPassword !== newPassword && (
              <p className="text-sm text-destructive px-1">{t('auth.passwordsDontMatch')}</p>
            )}
            {error && <p className="text-sm text-destructive px-1">{error}</p>}
            <button
              type="submit"
              disabled={loading || newPassword.length < 6 || newPassword !== confirmNewPassword}
              className="w-full h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-display font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : t('auth.updatePassword')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    // overflow-hidden used to live on this root, which clipped the sign-in
    // block on any viewport shorter than the content (App Review saw exactly
    // that on an iPad: "the bottom options were not visible"). Only the
    // background needs clipping — the drifting orbs are positioned outside the
    // bounds — so it moves down one level and the screen scrolls when it must.
    <div className="relative flex min-h-dvh flex-col justify-between bg-background px-7 pt-[max(2.5rem,calc(env(safe-area-inset-top)+0.5rem))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      {/* Cinematic background */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        <img
          src={heroLogin}
          alt="Mountain trail at dawn"
          className="w-full h-full object-cover opacity-60 scale-105"
          loading="eager"
          decoding="async"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-b from-background/70 via-transparent to-transparent" />

        {/* Animated drifting accent orbs */}
        <motion.div
          aria-hidden
          className="absolute -top-32 -right-40 w-[420px] h-[420px] rounded-full bg-accent/30 blur-[120px]"
          animate={{ x: [0, 40, -20, 0], y: [0, 30, 60, 0], scale: [1, 1.1, 0.95, 1] }}
          transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          aria-hidden
          className="absolute top-1/3 -left-32 w-[340px] h-[340px] rounded-full bg-[hsl(280_70%_60%/0.18)] blur-[110px]"
          animate={{ x: [0, 30, -10, 0], y: [0, -20, 30, 0], scale: [1, 1.08, 0.92, 1] }}
          transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
        />
        <motion.div
          aria-hidden
          className="absolute bottom-0 right-0 w-[280px] h-[280px] rounded-full bg-[hsl(200_80%_55%/0.18)] blur-[100px]"
          animate={{ x: [0, -30, 20, 0], y: [0, -40, -10, 0], scale: [1, 1.05, 0.95, 1] }}
          transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut', delay: 4 }}
        />
      </div>

      {/* Top — wordmark */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center gap-3 pt-6"
      >
        <span className="text-2xl font-extrabold tracking-[0.35em] text-foreground uppercase">
          Routte
        </span>
        <div className="h-px w-8 bg-accent shadow-[0_0_8px_hsl(var(--accent))]" />
        <span className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-muted-foreground">{t('auth.descriptor')}</span>
      </motion.div>

      {/* Bottom — content + actions */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-sm lg:max-w-md mx-auto flex flex-col gap-7 lg:bg-background/60 lg:backdrop-blur-2xl lg:p-8 lg:rounded-3xl lg:border lg:border-white/10"
      >
        <div className="text-center space-y-3">
          <h1 className="text-[40px] leading-[1.05] font-display font-bold tracking-tight text-foreground">
            {t('auth.headline1')}<br /><span className="font-serif-editorial italic font-normal">{t('auth.headline2')}</span>
          </h1>
          <p className="text-muted-foreground text-base leading-relaxed max-w-[280px] mx-auto">
            {t('auth.tagline')}
          </p>
        </div>


        {showForm ? (
          <form onSubmit={handleEmail} className="w-full space-y-3">
            {/* text-base (16px) is load-bearing: iOS zooms the page into any
                focused input smaller than that, and never zooms back out. */}
            <input
              type="email" required placeholder={t('auth.email')} value={email} onChange={(e) => setEmail(e.target.value)}
              autoComplete="email" autoCapitalize="none" autoCorrect="off" inputMode="email"
              className="w-full h-14 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md px-4 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent/40 transition-all"
            />
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'} required minLength={6}
                placeholder={t('auth.password')} value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                className="w-full h-14 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md pl-4 pr-12 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent/40 transition-all"
              />
              <button
                type="button" onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {mode === 'signup' && (
              <div className="space-y-1">
                <input
                  type={showPassword ? 'text' : 'password'} required
                  placeholder={t('auth.confirmPassword')} value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  className={`w-full h-14 rounded-2xl border backdrop-blur-md px-4 text-base text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 transition-all ${
                    confirmPassword && !passwordsMatch
                      ? 'border-destructive/60 bg-destructive/5 focus:ring-destructive/30'
                      : 'border-white/10 bg-white/5 focus:ring-accent/40 focus:border-accent/40'
                  }`}
                />
                {confirmPassword && !passwordsMatch && (
                  <p className="text-[11px] text-destructive px-1">{t('auth.passwordsDontMatch')}</p>
                )}
              </div>
            )}
            {error && (
              <div role="alert" className="text-[11px] text-destructive bg-destructive/10 border border-destructive/30 rounded-xl px-3 py-2">
                {error}
              </div>
            )}
            <button
              type="submit" disabled={!canSubmit}
              className="w-full h-14 rounded-2xl bg-accent text-accent-foreground font-bold text-sm shadow-lg shadow-accent/25 hover:bg-accent/90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:active:scale-100 flex items-center justify-center gap-2"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : (mode === 'login' ? t('auth.signIn') : t('auth.createAccount'))}
            </button>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setConfirmPassword(''); }}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                {mode === 'login' ? t('auth.noAccount') : t('auth.haveAccount')}
              </button>
              {mode === 'login' && (
                <button
                  type="button" onClick={handleForgotPassword} disabled={loading}
                  className="text-xs text-accent hover:opacity-80 transition-opacity disabled:opacity-50"
                >
                  {t('auth.forgot')}
                </button>
              )}
            </div>
            {/* The way back to Google / Apple — the form used to be a dead end. */}
            <button
              type="button" onClick={() => { setShowForm(false); setError(null); }}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground transition-colors pt-1"
            >
              {t('auth.otherWays')}
            </button>
          </form>
        ) : (
          <div className="w-full space-y-3">
            <button
              onClick={() => setShowForm(true)}
              className="w-full h-14 rounded-2xl bg-accent text-accent-foreground font-bold text-sm shadow-lg shadow-accent/25 hover:bg-accent/90 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {t('auth.signInOrSignUp')}
            </button>
            <button
              onClick={handleGoogle} disabled={loading}
              className="w-full h-14 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md text-foreground font-semibold text-sm hover:bg-white/10 active:scale-[0.98] transition-all flex items-center justify-center gap-3"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              {t('auth.continueGoogle')}
            </button>
            <button
              onClick={handleApple} disabled={loading}
              className="w-full h-14 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md text-foreground font-semibold text-sm hover:bg-white/10 active:scale-[0.98] transition-all flex items-center justify-center gap-3"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M17.05 12.54c-.02-2.2 1.8-3.26 1.88-3.31-1.02-1.5-2.62-1.7-3.19-1.72-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.87-.76-1.48.02-2.84.86-3.6 2.18-1.53 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.25 2.74 2.2 1.1-.04 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.08 2.65-2.14.84-1.23 1.18-2.42 1.2-2.48-.03-.01-2.29-.88-2.31-3.5zM14.86 5.9c.6-.74 1.01-1.75.9-2.77-.87.04-1.94.59-2.57 1.32-.56.64-1.06 1.68-.93 2.67.98.08 1.98-.5 2.6-1.22z"/>
              </svg>
              {t('auth.continueApple')}
            </button>

            <button
              onClick={() => navigate('/demo')}
              className="w-full text-center text-xs text-muted-foreground hover:text-foreground transition-colors pt-1"
            >
              {t('auth.seeSample')}
            </button>
          </div>
        )}

        <p className="text-center text-[11px] text-muted-foreground/70 leading-relaxed px-4">
          {t('auth.terms')}{' '}
          <button type="button" onClick={() => navigate('/terms')} className="underline underline-offset-2 text-muted-foreground hover:text-foreground">{t('auth.termsLink')}</button> {t('auth.and')}{' '}
          <button type="button" onClick={() => navigate('/privacy')} className="underline underline-offset-2 text-muted-foreground hover:text-foreground">{t('auth.privacy')}</button>.
        </p>

      </motion.div>
    </div>
  );
};

export default Auth;
