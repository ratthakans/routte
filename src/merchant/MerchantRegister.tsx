import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search, Loader2, MapPin, CheckCircle2, LogOut, Clock } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import AccountFooter from './AccountFooter';
import LoadError from './LoadError';
import { searchPois, submitClaim, requestVenue, getMyVenues, type Venue } from '@/lib/merchant';
import { errorText } from './errors';

interface PendingClaim { id: string; created_at: string; venue: string | null }

const MerchantRegister = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [pendingClaims, setPendingClaims] = useState<PendingClaim[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Venue[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchTick, setSearchTick] = useState(0);
  const [picked, setPicked] = useState<Venue | null>(null);
  const [business, setBusiness] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [reqMode, setReqMode] = useState(false);
  const [reqCity, setReqCity] = useState('');
  const [reqUrl, setReqUrl] = useState('');
  const [reqBusy, setReqBusy] = useState(false);
  const [reqSent, setReqSent] = useState(false);
  const bizType = (() => { try { return sessionStorage.getItem('routte_biz_type'); } catch { return null; } })();
  const typeLabel = bizType ? bizType[0].toUpperCase() + bizType.slice(1) : null;

  const sendVenueRequest = async () => {
    if (q.trim().length < 2) return;
    setReqBusy(true);
    const res = await requestVenue(q.trim(), reqCity.trim(), reqUrl.trim(), '', (bizType as any) || null);
    setReqBusy(false);
    if (!res.ok) { toast.error(errorText(t, res.error, 'merchant.register.couldNotSend')); return; }
    setReqSent(true);
  };

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login', { replace: true }); return; }
      setEmail(user.email ?? '');
      try {
        const vs = await getMyVenues(user.id);
        if (vs.length) { navigate('/', { replace: true }); return; }
      } catch { /* offline — fall through to the claim UI */ }
      // A pending claim means "wait for review", not "start over with search".
      const { data: claims } = await supabase.from('poi_claims')
        .select('id, poi_id, status, created_at')
        .eq('requester_id', user.id)
        .order('created_at', { ascending: false });
      const pending = ((claims || []) as { id: string; poi_id: string; status: string; created_at: string }[])
        .filter((c) => c.status === 'pending');
      if (!pending.length) return;
      // poi_claims.poi_id has no FK, so PostgREST can't embed pois(name) — join by hand.
      const { data: pois } = await supabase.from('pois')
        .select('id, name').in('id', pending.map((c) => c.poi_id));
      const names = new Map((pois || []).map((p) => [p.id, p.name]));
      setPendingClaims(pending.map((c) => ({ id: c.id, created_at: c.created_at, venue: names.get(c.poi_id) ?? null })));
    })();
  }, [navigate]);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (q.trim().length < 2) { setResults([]); setSearchFailed(false); return; }
      setSearching(true);
      try { setResults(await searchPois(q)); setSearchFailed(false); }
      catch { setResults([]); setSearchFailed(true); }
      setSearching(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q, searchTick]);

  const submit = async () => {
    if (!picked || !business.trim() || !email.trim()) { toast.error(t('merchant.register.fillBusinessEmail')); return; }
    setSaving(true);
    const res = await submitClaim(picked.id, business.trim(), email.trim(), phone, message);
    setSaving(false);
    if (!res.ok) { toast.error(errorText(t, res.error, 'merchant.register.couldNotSubmit')); return; }
    setDone(true);
  };

  const logout = async () => { await supabase.auth.signOut(); navigate('/login', { replace: true }); };

  if (done) {
    return (
      <div className="min-h-screen bg-background safe-area-top flex flex-col items-center justify-center px-8 text-center">
        <CheckCircle2 className="w-14 h-14 text-emerald-400" />
        <h1 className="text-xl font-display font-bold text-foreground mt-4">{t('merchant.register.requestSentTitle')}</h1>
        <p className="text-sm text-muted-foreground mt-2 max-w-xs">
          {t('merchant.register.reviewClaim')}
        </p>
        <button onClick={logout} className="mt-6 px-5 h-11 rounded-xl border border-border text-foreground font-semibold text-sm">{t('merchant.common.signOut')}</button>
        <AccountFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background safe-area-top pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <div className="w-full max-w-lg mx-auto px-5">
        <header className="flex items-center justify-between pt-5">
          <div>
            <span className="font-logo text-lg tracking-[0.2em] text-foreground">ROUTTE</span>
            <p className="text-xs font-mono-data uppercase tracking-[0.22em] text-accent mt-0.5">{t('merchant.register.registerYourVenue')}</p>
          </div>
          <button onClick={logout} className="w-11 h-11 -mr-2 flex items-center justify-center text-muted-foreground hover:text-destructive" aria-label={t('merchant.common.signOut')}>
            <LogOut className="w-[18px] h-[18px]" />
          </button>
        </header>

        {typeLabel && (
          <span className="inline-flex items-center gap-1.5 mt-4 px-3 py-1 rounded-full bg-accent/10 border border-accent/30 text-accent text-[12px] font-bold">
            {typeLabel}
          </span>
        )}
        {/* Pending claim(s) — waiting on admin review, not a blank slate */}
        {pendingClaims.length > 0 && (
          <div className="mt-5 space-y-3">
            {pendingClaims.map((c) => (
              <div key={c.id} className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3">
                <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  {c.venue && <p className="text-sm font-display font-bold text-foreground truncate">{c.venue}</p>}
                  <p className="text-sm text-amber-400">{t('merchant.register.pendingTitle')}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t('merchant.register.pendingSubmitted', { date: new Date(c.created_at).toLocaleDateString() })}
                  </p>
                </div>
              </div>
            ))}
            {!showSearch && (
              <button onClick={() => setShowSearch(true)}
                className="w-full h-11 rounded-xl border border-border text-foreground font-semibold text-sm">
                {t('merchant.register.claimAnother')}
              </button>
            )}
          </div>
        )}

        {(pendingClaims.length === 0 || showSearch) && (
        <>
        <p className="text-sm text-muted-foreground mt-3">
          {t('merchant.register.findYourPlace', { type: bizType || t('merchant.register.place') })}
        </p>

        {/* Search */}
        <div className="relative mt-5">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q} onChange={(e) => { setQ(e.target.value); setPicked(null); }}
            placeholder={t('merchant.register.searchPlaceholder')}
            className="w-full h-12 rounded-xl border border-border bg-background pl-9 pr-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          {searching && <Loader2 className="w-4 h-4 animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />}
        </div>

        {!picked && results.length > 0 && (
          <div className="mt-2 rounded-2xl border border-border bg-card overflow-hidden">
            {results.map((v) => (
              <button key={v.id} onClick={() => { setPicked(v); setBusiness(v.name); setResults([]); setQ(v.name); }}
                className="w-full px-4 py-3 text-left hover:bg-secondary/50 border-b border-border/50 last:border-0">
                <p className="text-sm text-foreground">{v.name}</p>
                {v.city && <p className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" />{v.city}</p>}
              </button>
            ))}
          </div>
        )}
        {!picked && searchFailed && !searching && (
          <div className="mt-2"><LoadError compact message={t('merchant.register.searchFailed')} onRetry={() => setSearchTick((n) => n + 1)} /></div>
        )}
        {!picked && q.trim().length >= 2 && !searching && !searchFailed && results.length === 0 && !reqMode && !reqSent && (
          <div className="mt-2 rounded-2xl border border-dashed border-border p-4 text-center">
            <p className="text-[12px] text-muted-foreground">{t('merchant.register.noMatch', { q: q.trim() })}</p>
            <button onClick={() => { setReqMode(true); setReqCity(''); setReqUrl(''); }}
              className="mt-2 inline-flex items-center gap-1.5 h-11 px-4 rounded-xl bg-accent text-accent-foreground text-[12px] font-bold">
              {t('merchant.register.requestWeAddIt')}
            </button>
          </div>
        )}

        {!picked && reqMode && !reqSent && (
          <div className="mt-2 rounded-2xl border border-border bg-card p-4 space-y-3">
            <p className="text-sm font-display font-bold text-foreground">{t('merchant.register.addQuoted', { q: q.trim() })}</p>
            <input value={reqCity} onChange={(e) => setReqCity(e.target.value)} placeholder={t('merchant.register.cityPlaceholder')}
              className="w-full h-11 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <input value={reqUrl} onChange={(e) => setReqUrl(e.target.value)} placeholder={t('merchant.register.mapsLinkPlaceholder')}
              className="w-full h-11 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <div className="flex gap-2">
              <button onClick={sendVenueRequest} disabled={reqBusy}
                className="flex-1 h-11 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
                {reqBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : t('merchant.register.sendRequest')}
              </button>
              <button onClick={() => setReqMode(false)} className="h-11 px-4 rounded-xl border border-border text-muted-foreground text-sm">{t('merchant.common.cancel')}</button>
            </div>
          </div>
        )}

        {reqSent && (
          <div className="mt-2 rounded-2xl border border-accent/40 bg-coral-light/40 p-4 text-center">
            <p className="text-sm font-display font-bold text-accent">{t('merchant.register.requestSentEmoji')}</p>
            <p className="text-[12px] text-muted-foreground mt-1">{t('merchant.register.weWillAdd')}</p>
          </div>
        )}

        {picked && (
          <div className="mt-5 space-y-3">
            <div className="rounded-xl border border-accent/40 bg-coral-light/40 p-3">
              <p className="text-sm font-display font-bold text-accent">{picked.name}</p>
              {picked.city && <p className="text-xs text-muted-foreground">{picked.city}</p>}
            </div>
            <input value={business} onChange={(e) => setBusiness(e.target.value)} placeholder={t('merchant.register.businessNamePlaceholder')}
              className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('merchant.register.contactEmailPlaceholder')} type="email"
              className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={t('merchant.register.phonePlaceholder')}
              className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder={t('merchant.register.verifyPlaceholder')}
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <button onClick={submit} disabled={saving}
              className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t('merchant.register.sendClaim')}
            </button>
          </div>
        )}
        </>
        )}
        <AccountFooter />
      </div>
    </div>
  );
};

export default MerchantRegister;
