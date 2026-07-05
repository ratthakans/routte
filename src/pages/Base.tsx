import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Loader2, MapPin, Users, Check, Laptop, ChevronRight } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { haptic } from '@/lib/haptic';
import { toast } from 'sonner';
import { NOMAD_CITIES, getMyBase, setBase, getCityPresence, wave, type CityPresence } from '@/lib/presence';

const Base = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [city, setCity] = useState('Chiang Mai');
  const [until, setUntil] = useState('');
  const [visible, setVisible] = useState(true);
  const [presence, setPresence] = useState<CityPresence>({ count: 0, members: [] });
  const [saving, setSaving] = useState(false);
  const [hasBase, setHasBase] = useState(false);

  const loadPresence = async (c: string) => setPresence(await getCityPresence(c));

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/auth'); return; }
      try {
        const mine = await getMyBase(user.id);
        if (mine) {
          setCity(mine.city); setUntil(mine.base_until || ''); setVisible(mine.visible); setHasBase(true);
          await loadPresence(mine.city);
        } else {
          await loadPresence('Chiang Mai');
        }
      } catch { /* backend pending */ }
      setLoading(false);
    })();
  }, [navigate]);

  const onCity = async (c: string) => { setCity(c); await loadPresence(c); };

  const save = async () => {
    setSaving(true);
    const res = await setBase(city, until || null, visible);
    setSaving(false);
    if (!res.ok) { toast.error(res.reason || 'Could not save.'); return; }
    haptic('medium');
    setHasBase(true);
    toast.success(`You're basing in ${city}`);
    loadPresence(city);
  };

  return (
    <div className="min-h-screen bg-background pb-28 md:pb-10">
      <div className="w-full max-w-2xl mx-auto md:px-8">
        <header className="flex items-center gap-3 px-5 pt-4">
          <button onClick={() => navigate(-1)} className="w-9 h-9 -ml-1 flex items-center justify-center text-muted-foreground hover:text-foreground" aria-label="Back">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <span className="text-lg font-logo text-foreground">ROUTTE</span>
            <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              <span className="text-accent font-medium">Base Mode</span>
            </p>
          </div>
        </header>

        {loading ? (
          <div className="px-5 pt-6"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground mx-auto" /></div>
        ) : (
          <div className="px-5 pt-4 space-y-5">
            <p className="text-sm text-muted-foreground">
              Set where you’re basing to tune your routes, perks, and see who else is around.
            </p>

            {/* City picker */}
            <div>
              <label className="text-[10px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">Your base</label>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {NOMAD_CITIES.map((c) => (
                  <button key={c} onClick={() => onCity(c)}
                    className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-full border text-[12px] font-bold transition-colors ${
                      city === c ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-muted-foreground'
                    }`}>
                    <MapPin className="w-3 h-3" /> {c}
                  </button>
                ))}
              </div>
            </div>

            {/* Presence */}
            <div className="rounded-2xl border border-border bg-card p-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-accent" />
                <p className="text-sm font-display font-bold text-foreground">
                  {presence.count} {presence.count === 1 ? 'nomad' : 'nomads'} in {city}
                </p>
              </div>
              {presence.members.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {presence.members.map((m) => (
                    <span key={m.user_id} className="inline-flex items-center gap-1.5 pl-2.5 pr-1 h-8 rounded-full surface-2 border border-border text-[12px] text-foreground">
                      <span>{(m.icons[0]) || '🧭'}</span> {m.name}
                      {!m.is_me && (
                        <button
                          onClick={async () => {
                            haptic('light');
                            const r = await wave(m.user_id);
                            if (r.ok) toast.success(`Waved at ${m.name} 👋`);
                            else toast.error(r.reason === 'too_many' ? 'Too many waves — slow down' : 'Could not wave');
                          }}
                          className="w-6 h-6 rounded-full bg-accent/15 hover:bg-accent/25 flex items-center justify-center text-[13px]"
                          aria-label={`Wave at ${m.name}`}
                        >👋</button>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-muted-foreground mt-2">Be the first to base here.</p>
              )}
            </div>

            {/* Work spots entry */}
            <button
              onClick={() => navigate('/work')}
              className="w-full rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 hover:border-accent/40 transition-colors text-left"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">
                <Laptop className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-display font-bold text-foreground">Work spots in {city}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Wifi, power & quiet — find where to focus now.</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </button>

            {/* Until + visibility */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">Until (optional)</label>
                <input type="date" value={until} onChange={(e) => setUntil(e.target.value)}
                  className="mt-2 w-full h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
              </div>
              <button onClick={() => setVisible((v) => !v)}
                className={`mt-6 h-11 rounded-xl border text-[12px] font-bold flex items-center justify-center gap-1.5 ${
                  visible ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-muted-foreground'
                }`}>
                {visible ? <Check className="w-3.5 h-3.5" /> : null} Show me to nomads
              </button>
            </div>

            <button onClick={save} disabled={saving}
              className="w-full h-13 py-3.5 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm active:scale-[0.98] transition-transform disabled:opacity-60 flex items-center justify-center gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : (hasBase ? 'Update base' : `Base in ${city}`)}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Base;
