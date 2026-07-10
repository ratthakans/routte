import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, MapPin, Ticket, Route as RouteIcon, Globe2, Compass } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { getJourney, type Journey as JourneyData } from '@/lib/journey';
import { reportError } from '@/lib/analytics';
import { useTranslation } from 'react-i18next';

const fmt = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

const Journey = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [data, setData] = useState<JourneyData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/auth'); return; }
      try { setData(await getJourney(user.id)); } catch (e) { reportError('journey_load', e); }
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
              <span className="text-accent font-medium">{t('passport.travelMap')}</span>
            </p>
          </div>
        </header>

        <div className="px-5 pt-4">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            className="relative rounded-3xl overflow-hidden border border-border shadow-elevated mb-5">
            <div className="absolute inset-0 bg-gradient-to-br from-accent/25 via-background to-background" />
            <div className="absolute inset-0 noise opacity-60" />
            <div className="relative p-6">
              <div className="flex items-center gap-1.5 text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent">
                <Globe2 className="w-3 h-3" /> {t('journey.subtitle')}
              </div>
              <div className="flex items-end gap-6 mt-4">
                <Stat icon={MapPin} value={data?.totalCities ?? 0} label={t('journey.cities')} />
                <Stat icon={RouteIcon} value={data?.totalTrips ?? 0} label={t('journey.trips')} />
                <Stat icon={Ticket} value={data?.totalStamps ?? 0} label={t('journey.stamps')} accent />
              </div>
            </div>
          </motion.div>

          <button onClick={() => navigate('/cities')}
            className="w-full rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 hover:border-accent/40 transition-colors text-left mb-5">
            <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-display font-bold text-foreground">{t('cities.whereNext')}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{t('cities.subtitle')}</p>
            </div>
          </button>

          {loading ? (
            <div className="space-y-2">{[0, 1].map((i) => <div key={i} className="h-20 rounded-2xl bg-secondary/40 animate-pulse" />)}</div>
          ) : !data || data.cities.length === 0 ? (
            <div className="text-center py-12 rounded-2xl border border-dashed border-border">
              <p className="text-sm font-medium text-foreground">{t('journey.empty')}</p>
              <p className="text-xs text-muted-foreground mt-1">{t('journey.emptyBody')}</p>
              <button onClick={() => navigate('/home')} className="mt-3 px-4 py-2 rounded-full bg-gradient-accent text-accent-foreground text-sm font-bold">{t('home.createRoutte')}</button>
            </div>
          ) : (
            <div className="relative pl-6">
              <div className="absolute left-[7px] top-2 bottom-2 w-px bg-border" />
              <div className="space-y-3">
                {data.cities.map((c, i) => (
                  <motion.div key={c.city} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="relative">
                    <span className={`absolute -left-6 top-4 w-3.5 h-3.5 rounded-full border-2 ${i === 0 ? 'bg-accent border-accent shadow-[0_0_8px_hsl(var(--accent))]' : 'bg-background border-border'}`} />
                    <div className={`rounded-2xl border p-4 ${i === 0 ? 'border-accent/40 bg-gradient-to-br from-accent/10 to-transparent' : 'border-border bg-card'}`}>
                      <h3 className="text-base font-display font-bold text-foreground flex items-center gap-1.5"><MapPin className="w-4 h-4 text-accent" /> {c.city}</h3>
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {c.first === c.last ? fmt(c.first) : `${fmt(c.first)} – ${fmt(c.last)}`}
                      </p>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {c.trips > 0 && <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full surface-2 border border-border text-[11px] text-foreground"><RouteIcon className="w-3 h-3 text-accent" /> {c.trips} {c.trips === 1 ? 'trip' : 'trips'}</span>}
                        {c.stamps > 0 && <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-coral-light text-accent text-[11px] font-bold"><Ticket className="w-3 h-3" /> {c.stamps} {c.stamps === 1 ? 'stamp' : 'stamps'}</span>}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const Stat = ({ icon: Icon, value, label, accent }: { icon: any; value: string | number; label: string; accent?: boolean }) => (
  <div>
    <div className="flex items-center gap-1 text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground"><Icon className="w-3 h-3" /> {label}</div>
    <p className={`text-2xl font-display font-bold mt-0.5 tabular-nums ${accent ? 'text-accent' : 'text-foreground'}`}>{value}</p>
  </div>
);

export default Journey;
