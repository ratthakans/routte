import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Wifi, Zap, Volume2, VolumeX, Clock, MapPin, Loader2, Sparkles } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getMyBase } from '@/lib/presence';
import { getWorkSpots, type WorkSpot } from '@/lib/workspots';

const FILTERS = [
  { id: 'wifi', label: 'Fast wifi', test: (s: WorkSpot) => (s.wifi_mbps ?? 0) >= 60 },
  { id: 'power', label: 'Power', test: (s: WorkSpot) => s.has_power },
  { id: 'quiet', label: 'Quiet', test: (s: WorkSpot) => s.noise === 'quiet' },
  { id: 'open', label: 'Open now', test: (s: WorkSpot) => s.openNow },
] as const;

const noiseIcon = (n: WorkSpot['noise']) => (n === 'quiet' ? VolumeX : Volume2);

const WorkSpots = () => {
  const navigate = useNavigate();
  const [city, setCity] = useState('Chiang Mai');
  const [spots, setSpots] = useState<WorkSpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<Set<string>>(new Set());

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/auth'); return; }
      let c = 'Chiang Mai';
      try { const base = await getMyBase(user.id); if (base?.city) c = base.city; } catch { /* ignore */ }
      setCity(c);
      try { setSpots(await getWorkSpots(c)); } catch { /* backend pending */ }
      setLoading(false);
    })();
  }, [navigate]);

  const toggle = (id: string) => setActive((prev) => {
    const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n;
  });

  const filtered = useMemo(
    () => spots.filter((s) => FILTERS.every((f) => !active.has(f.id) || f.test(s))),
    [spots, active],
  );
  const focus = useMemo(() => filtered.find((s) => s.openNow && s.focusScore >= 6), [filtered]);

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
              <span className="text-accent font-medium">Work spots · {city}</span>
            </p>
          </div>
        </header>

        <div className="px-5 pt-4">
          {/* filters */}
          <div className="flex flex-wrap gap-1.5 mb-4">
            {FILTERS.map((f) => {
              const on = active.has(f.id);
              return (
                <button key={f.id} onClick={() => toggle(f.id)}
                  className={`px-3 h-8 rounded-full border text-[12px] font-bold transition-colors ${on ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-muted-foreground'}`}>
                  {f.label}
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-2xl bg-secondary/40 animate-pulse" />)}</div>
          ) : (
            <>
              {/* Focus now */}
              {focus && (
                <div className="rounded-2xl border border-accent/40 bg-gradient-to-br from-accent/12 to-transparent p-4 mb-4">
                  <div className="flex items-center gap-1.5 text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">
                    <Sparkles className="w-3 h-3" /> Focus now
                  </div>
                  <p className="text-base font-display font-bold text-foreground">{focus.name}</p>
                  <p className="text-[12px] text-muted-foreground">{focus.vibe}</p>
                  <div className="flex items-center gap-3 mt-2 text-[11px] text-foreground/80">
                    <span className="flex items-center gap-1"><Wifi className="w-3 h-3 text-accent" />{focus.wifi_mbps} Mbps</span>
                    {focus.has_power && <span className="flex items-center gap-1"><Zap className="w-3 h-3 text-accent" />power</span>}
                    <span className="flex items-center gap-1"><VolumeX className="w-3 h-3" />{focus.noise}</span>
                  </div>
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="text-center py-12 rounded-2xl border border-dashed border-border">
                  <p className="text-sm text-muted-foreground">No work spots match. Try fewer filters.</p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filtered.map((s) => {
                    const NoiseIcon = noiseIcon(s.noise);
                    return (
                      <motion.div key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                        className="rounded-2xl border border-border bg-card p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-display font-bold text-foreground">{s.name}</h3>
                            <p className="text-[11px] text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" />{s.area} · {s.price_band}</p>
                          </div>
                          <span className={`text-[10px] font-mono-data px-2 py-0.5 rounded-full shrink-0 ${s.openNow ? 'text-emerald-400 bg-emerald-500/10' : 'text-muted-foreground bg-secondary'}`}>
                            {s.openNow ? 'open' : 'closed'}
                          </span>
                        </div>
                        {s.vibe && <p className="text-[12px] text-muted-foreground mt-1.5">{s.vibe}</p>}
                        <div className="flex flex-wrap items-center gap-3 mt-2.5 text-[11px] text-foreground/80">
                          <span className="flex items-center gap-1"><Wifi className="w-3 h-3 text-accent" />{s.wifi_mbps} Mbps</span>
                          <span className="flex items-center gap-1"><Zap className={`w-3 h-3 ${s.has_power ? 'text-accent' : 'text-muted-foreground opacity-40'}`} />{s.has_power ? 'power' : 'no power'}</span>
                          <span className="flex items-center gap-1"><NoiseIcon className="w-3 h-3" />{s.noise}</span>
                          {s.open_hour != null && <span className="flex items-center gap-1 text-muted-foreground"><Clock className="w-3 h-3" />{s.open_hour === 0 && s.close_hour === 24 ? '24h' : `${s.open_hour}:00–${s.close_hour}:00`}</span>}
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default WorkSpots;
