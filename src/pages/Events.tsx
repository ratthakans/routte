import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Loader2, Calendar, MapPin, Users, Lock, Check } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { track } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import { getEvents, rsvpEvent, cancelRsvp, EVENT_REASON, type EventItem } from '@/lib/events';

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

const Events = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate('/auth'); return; }
    try { setItems(await getEvents(user.id)); } catch { /* backend pending */ }
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const toggle = async (e: EventItem) => {
    setBusy(e.id);
    const res = e.rsvped ? await cancelRsvp(e.id) : await rsvpEvent(e.id);
    setBusy(null);
    if (!res.ok) { toast.error(EVENT_REASON[res.reason || ''] || res.reason || 'Could not update.'); return; }
    if (!e.rsvped) { haptic('medium'); track('event_rsvp', { id: e.id }); toast.success("You're going 🎉"); }
    else toast('RSVP cancelled');
    load();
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
              <span className="text-accent font-medium">Meetups</span>
            </p>
          </div>
        </header>

        <div className="px-5 pt-4">
          {loading ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-32 rounded-2xl bg-secondary/40 animate-pulse" />)}</div>
          ) : items.length === 0 ? (
            <div className="text-center py-14 rounded-2xl border border-dashed border-border">
              <Calendar className="w-8 h-8 mx-auto mb-2 text-muted-foreground opacity-50" />
              <p className="text-sm text-muted-foreground">No upcoming meetups yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((e) => {
                const full = e.capacity != null && e.going >= e.capacity && !e.rsvped;
                return (
                  <motion.div key={e.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border overflow-hidden ${e.rsvped ? 'border-accent/40 bg-gradient-to-br from-accent/10 to-transparent' : 'border-border bg-card'}`}>
                    {e.cover_url && <img src={e.cover_url} alt="" className="w-full h-36 object-cover" loading="lazy" />}
                    <div className="p-4">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full surface-2 border border-border text-[10px] text-muted-foreground">
                        {e.hostIcon} {e.host}
                      </span>
                      {e.price > 0 && <span className="text-[10px] font-mono-data text-accent">฿{e.price}</span>}
                      {!e.eligible && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-amber-400 ml-auto">
                          <Lock className="w-3 h-3" /> {e.lockIcons.join(' ')} only
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-display font-bold text-foreground">{e.title}</h3>
                    {e.description && <p className="text-[12px] text-muted-foreground mt-1">{e.description}</p>}

                    <div className="flex flex-wrap items-center gap-3 mt-3 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{fmtDate(e.starts_at)}</span>
                      {e.location_text && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{e.location_text}</span>}
                      {e.capacity != null && <span className="flex items-center gap-1"><Users className="w-3 h-3" />{e.going}/{e.capacity}</span>}
                    </div>

                    <div className="mt-3 pt-3 border-t border-border/50">
                      {!e.eligible ? (
                        <button onClick={() => navigate('/communities')}
                          className="w-full h-10 rounded-xl border border-border text-[12px] font-bold text-muted-foreground flex items-center justify-center gap-1.5">
                          <Lock className="w-3.5 h-3.5" /> Get the badge to join
                        </button>
                      ) : (
                        <button onClick={() => toggle(e)} disabled={busy === e.id || full}
                          className={`w-full h-10 rounded-xl text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors ${
                            e.rsvped ? 'border border-border text-muted-foreground' : 'bg-gradient-accent text-accent-foreground'
                          } disabled:opacity-50`}>
                          {busy === e.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            : e.rsvped ? <><Check className="w-3.5 h-3.5" /> Going — tap to cancel</>
                            : full ? 'Full' : `RSVP${e.price > 0 ? ` · ฿${e.price}` : ' · Free'}`}
                        </button>
                      )}
                    </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Events;
