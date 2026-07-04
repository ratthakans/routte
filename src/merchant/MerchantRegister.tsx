import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Loader2, MapPin, CheckCircle2, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { searchPois, submitClaim, getMyVenues, type Venue } from '@/lib/merchant';

const MerchantRegister = () => {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Venue[]>([]);
  const [searching, setSearching] = useState(false);
  const [picked, setPicked] = useState<Venue | null>(null);
  const [business, setBusiness] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login', { replace: true }); return; }
      setEmail(user.email ?? '');
      const vs = await getMyVenues(user.id);
      if (vs.length) navigate('/', { replace: true });
    })();
  }, [navigate]);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (q.trim().length < 2) { setResults([]); return; }
      setSearching(true);
      setResults(await searchPois(q));
      setSearching(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const submit = async () => {
    if (!picked || !business.trim() || !email.trim()) { toast.error('Fill in the business name and email.'); return; }
    setSaving(true);
    const res = await submitClaim(picked.id, business.trim(), email.trim(), phone, message);
    setSaving(false);
    if (!res.ok) { toast.error(res.error || 'Could not submit.'); return; }
    setDone(true);
  };

  const logout = async () => { await supabase.auth.signOut(); navigate('/login', { replace: true }); };

  if (done) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-8 text-center">
        <CheckCircle2 className="w-14 h-14 text-emerald-400" />
        <h1 className="text-xl font-display font-bold text-foreground mt-4">Request sent</h1>
        <p className="text-sm text-muted-foreground mt-2 max-w-xs">
          Routte will review your venue claim. Once approved, sign in again to start creating perks.
        </p>
        <button onClick={logout} className="mt-6 px-5 h-11 rounded-xl border border-border text-foreground font-semibold text-sm">Sign out</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="w-full max-w-lg mx-auto px-5">
        <header className="flex items-center justify-between pt-5">
          <div>
            <span className="font-logo text-lg tracking-[0.2em] text-foreground">ROUTTE</span>
            <p className="text-[10px] font-mono-data uppercase tracking-[0.22em] text-accent mt-0.5">Register your venue</p>
          </div>
          <button onClick={logout} className="w-9 h-9 flex items-center justify-center text-muted-foreground hover:text-destructive" aria-label="Sign out">
            <LogOut className="w-[18px] h-[18px]" />
          </button>
        </header>

        <p className="text-sm text-muted-foreground mt-4">
          Find your place on Routte and send a claim. It's free — Routte approves it, then you can offer perks.
        </p>

        {/* Search */}
        <div className="relative mt-5">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={q} onChange={(e) => { setQ(e.target.value); setPicked(null); }}
            placeholder="Search your venue name…"
            className="w-full h-12 rounded-xl border border-border bg-background pl-9 pr-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          {searching && <Loader2 className="w-4 h-4 animate-spin absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />}
        </div>

        {!picked && results.length > 0 && (
          <div className="mt-2 rounded-2xl border border-border bg-card overflow-hidden">
            {results.map((v) => (
              <button key={v.id} onClick={() => { setPicked(v); setBusiness(v.name); setResults([]); setQ(v.name); }}
                className="w-full px-4 py-3 text-left hover:bg-secondary/50 border-b border-border/50 last:border-0">
                <p className="text-sm text-foreground">{v.name}</p>
                {v.city && <p className="text-[11px] text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" />{v.city}</p>}
              </button>
            ))}
          </div>
        )}
        {!picked && q.trim().length >= 2 && !searching && results.length === 0 && (
          <p className="text-[12px] text-muted-foreground mt-2">No match. Ask Routte to add your venue first.</p>
        )}

        {picked && (
          <div className="mt-5 space-y-3">
            <div className="rounded-xl border border-accent/40 bg-coral-light/40 p-3">
              <p className="text-sm font-display font-bold text-accent">{picked.name}</p>
              {picked.city && <p className="text-[11px] text-muted-foreground">{picked.city}</p>}
            </div>
            <input value={business} onChange={(e) => setBusiness(e.target.value)} placeholder="Business / legal name"
              className="w-full h-12 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Contact email" type="email"
              className="w-full h-12 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone (optional)"
              className="w-full h-12 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder="Anything to help us verify you own this venue (optional)"
              className="w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <button onClick={submit} disabled={saving}
              className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Send claim'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default MerchantRegister;
