import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Store, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getMyVenues } from '@/lib/merchant';

const MerchantLogin = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  // Arriving from a "Register your business" CTA (business type picked on the
  // landing) means they're a new partner — default to Create account, not Sign in.
  const [mode, setMode] = useState<'signin' | 'signup'>(() => {
    try { return sessionStorage.getItem('routte_biz_type') ? 'signup' : 'signin'; } catch { return 'signin'; }
  });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        const venues = await getMyVenues(data.session.user.id);
        navigate(venues.length ? '/' : '/register', { replace: true });
      }
    });
  }, [navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({ email, password });
        if (err) throw err;
        // If email confirmation is required there's no session yet.
        if (!data.session) {
          setNotice(t('merchant.login.accountCreated'));
          setMode('signin');
          return;
        }
        navigate('/register', { replace: true });
        return;
      }
      const { data, error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) throw err;
      const venues = await getMyVenues(data.user!.id);
      // No approved venue yet → send them to register/claim one (free).
      navigate(venues.length ? '/' : '/register', { replace: true });
    } catch (err: any) {
      setError(err.message || (mode === 'signup' ? t('merchant.login.signUpFailed') : t('merchant.login.signInFailed')));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-background safe-area-top flex items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center gap-3 mb-8">
          <div className="w-12 h-12 rounded-xl bg-gradient-accent flex items-center justify-center shadow-lg shadow-accent/25">
            <Store className="w-6 h-6 text-accent-foreground" />
          </div>
          <div className="text-center">
            <div className="font-logo text-lg tracking-[0.3em]">ROUTTE</div>
            <div className="text-[10px] font-mono-data uppercase tracking-[0.25em] text-muted-foreground mt-1">
              {t('merchant.common.merchant')}
            </div>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-3 p-5 rounded-2xl border hairline bg-card/40 backdrop-blur-md">
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">{t('merchant.login.email')}</label>
            <input
              type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">{t('merchant.login.password')}</label>
            <input
              type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </div>
          {error && (
            <p className="text-[11px] text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2">{error}</p>
          )}
          {notice && (
            <p className="text-[11px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">{notice}</p>
          )}
          <button
            type="submit" disabled={loading}
            className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : (mode === 'signup' ? t('merchant.common.createAccount') : t('merchant.common.signIn'))}
          </button>
          <button
            type="button"
            onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(null); setNotice(null); }}
            className="w-full text-center text-[11px] text-muted-foreground hover:text-foreground transition-colors"
          >
            {mode === 'signin' ? t('merchant.login.newHere') : t('merchant.login.alreadyHaveAccount')}
          </button>
        </form>
        <p className="text-[10px] text-muted-foreground text-center mt-4">
          {mode === 'signup'
            ? t('merchant.login.afterCreating')
            : t('merchant.login.signInLinked')}
        </p>
      </div>
    </div>
  );
};

export default MerchantLogin;
