import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Wallet, Wifi, StickyNote, CalendarDays, Star } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { reportError } from '@/lib/analytics';

const from = (t: string) => (supabase.from as any)(t);

interface City {
  id: string; city: string; country: string; emoji: string;
  monthly_cost_usd: number | null; wifi_mbps: number | null;
  visa_note: string | null; best_months: string | null; vibe: string | null; nomad_score: number | null;
}

const Cities = () => {
  const navigate = useNavigate();
  const [cities, setCities] = useState<City[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/auth'); return; }
      try {
        const { data } = await from('city_intel')
          .select('id,city,country,emoji,monthly_cost_usd,wifi_mbps,visa_note,best_months,vibe,nomad_score')
          .eq('status', 'active').order('nomad_score', { ascending: false });
        setCities((data || []) as City[]);
      } catch (e) { reportError('cities_load', e); }
      setLoading(false);
    })();
  }, [navigate]);

  return (
    <div className="min-h-screen bg-background pb-28 md:pb-24">
      <div className="w-full max-w-2xl mx-auto md:px-8">
        <header className="flex items-center gap-3 px-5 pt-4">
          <button onClick={() => navigate(-1)} className="w-9 h-9 -ml-1 flex items-center justify-center text-muted-foreground hover:text-foreground" aria-label="Back">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <span className="text-lg font-logo text-foreground">ROUTTE</span>
            <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              <span className="text-accent font-medium">Where next?</span>
            </p>
          </div>
        </header>

        <div className="px-5 pt-4">
          <p className="text-sm text-muted-foreground mb-4">Cost, wifi, visa & best season — pick your next destination.</p>
          {loading ? (
            <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-28 rounded-2xl bg-secondary/40 animate-pulse" />)}</div>
          ) : cities.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border p-8 text-center">
              <p className="text-2xl mb-2">🗺️</p>
              <p className="text-sm font-medium text-foreground">City guides are on the way</p>
              <p className="text-[12px] text-muted-foreground mt-1">We're adding cost, wifi, visa & season intel for more destinations. Check back soon.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {cities.map((c) => (
                <motion.div key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl leading-none">{c.emoji}</span>
                      <div>
                        <h3 className="text-sm font-display font-bold text-foreground">{c.city}</h3>
                        <p className="text-[11px] text-muted-foreground">{c.country}</p>
                      </div>
                    </div>
                    {c.nomad_score != null && (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-coral-light text-accent text-[11px] font-bold shrink-0">
                        <Star className="w-3 h-3 fill-accent" /> {c.nomad_score}/10
                      </span>
                    )}
                  </div>
                  {c.vibe && <p className="text-[12px] text-muted-foreground mt-2">{c.vibe}</p>}
                  <div className="grid grid-cols-2 gap-y-1.5 gap-x-3 mt-3 text-[11px] text-foreground/85">
                    {c.monthly_cost_usd != null && <span className="flex items-center gap-1.5"><Wallet className="w-3 h-3 text-accent" />~${c.monthly_cost_usd}/mo</span>}
                    {c.wifi_mbps != null && <span className="flex items-center gap-1.5"><Wifi className="w-3 h-3 text-accent" />{c.wifi_mbps} Mbps</span>}
                    {c.best_months && <span className="flex items-center gap-1.5"><CalendarDays className="w-3 h-3 text-accent" />{c.best_months}</span>}
                    {c.visa_note && <span className="flex items-center gap-1.5"><StickyNote className="w-3 h-3 text-accent" />{c.visa_note}</span>}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Cities;
