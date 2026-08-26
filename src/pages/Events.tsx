import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { ArrowLeft, Loader2, Calendar, MapPin, Users, Lock, Check, X } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { track , reportError } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import { getEvents, rsvpEvent, cancelRsvp, createEventCheckout, EVENT_REASON, type EventItem } from '@/lib/events';
import { openCheckout } from '@/lib/openExternal';

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

const Events = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [items, setItems] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [selected, setSelected] = useState<EventItem | null>(null);

  const load = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate('/auth'); return; }
    try { setItems(await getEvents(user.id)); } catch (e) { reportError('events_load', e); }
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  // Returning from a successful ticket checkout.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('ticket') === 'ok') {
      haptic('success');
      toast.success(t('events.ticketOk'));
      window.history.replaceState({}, '', '/events');
    }
  }, []);

  const toggle = async (e: EventItem) => {
    setBusy(e.id);
    const res = e.rsvped ? await cancelRsvp(e.id) : await rsvpEvent(e.id);
    // Paid event → go through Stripe checkout instead of a free seat.
    if (!res.ok && res.reason === 'payment_required') {
      const co = await createEventCheckout(e.id);
      setBusy(null);
      // Not window.location on device — that navigates the app itself out to
      // Stripe with no way back. openCheckout reloads the list when the sheet
      // closes, so a paid seat shows as taken without a manual refresh.
      if (co.url) { await openCheckout(co.url, load); return; }
      toast(co.configured === false ? 'Payments are being set up — try again soon.' : (co.error || 'Could not start checkout.'));
      return;
    }
    setBusy(null);
    if (!res.ok) { toast.error(EVENT_REASON[res.reason || ''] || res.reason || 'Could not update.'); return; }
    if (!e.rsvped) { haptic('medium'); track('event_rsvp', { id: e.id }); toast.success("You're going 🎉"); }
    else toast('RSVP cancelled');
    setSelected((prev) => prev && prev.id === e.id
      ? { ...prev, rsvped: !e.rsvped, going: Math.max(0, prev.going + (e.rsvped ? -1 : 1)) } : prev);
    load();
  };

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
              <span className="text-accent font-medium">{t('events.title')}</span>
            </p>
          </div>
        </header>

        <div className="px-5 pt-4">
          {loading ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-32 rounded-2xl bg-secondary/40 animate-pulse" />)}</div>
          ) : items.length === 0 ? (
            <div className="text-center py-14 rounded-2xl border border-dashed border-border">
              <Calendar className="w-8 h-8 mx-auto mb-2 text-muted-foreground opacity-50" />
              <p className="text-sm text-muted-foreground">{t('events.empty')}</p>
            </div>
          ) : (
            <div className="space-y-3">
              {items.map((e) => {
                const full = e.capacity != null && e.going >= e.capacity && !e.rsvped;
                return (
                  <motion.div key={e.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    className={`rounded-2xl border overflow-hidden ${e.rsvped ? 'border-accent/40 bg-gradient-to-br from-accent/10 to-transparent' : 'border-border bg-card'}`}>
                    {e.cover_url && <img src={e.cover_url} alt="" className="w-full h-36 object-cover cursor-pointer" loading="lazy" onClick={() => setSelected(e)} />}
                    <div className="p-4">
                    <div className="cursor-pointer" onClick={() => setSelected(e)}>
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
                            : e.rsvped ? <><Check className="w-3.5 h-3.5" /> {t('events.going')} — tap to cancel</>
                            : full ? 'Full' : `${t('events.rsvp')}${e.price > 0 ? ` · ฿${e.price}` : ` · ${t('events.free')}`}`}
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

      {/* Meetup detail */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-foreground/50 backdrop-blur-sm flex items-end md:items-center justify-center" onClick={() => setSelected(null)}>
          <div className="w-full max-w-lg bg-card rounded-t-3xl md:rounded-3xl overflow-hidden max-h-[92vh] overflow-y-auto safe-area-bottom" onClick={(e) => e.stopPropagation()}>
            {selected.cover_url && <img src={selected.cover_url} alt="" className="w-full h-44 object-cover" />}
            <div className="p-5">
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full surface-2 border border-border text-[11px] text-muted-foreground">
                  {selected.hostIcon} {selected.host}
                </span>
                <button onClick={() => setSelected(null)} className="w-8 h-8 -mt-1 -mr-1 flex items-center justify-center text-muted-foreground"><X className="w-4 h-4" /></button>
              </div>
              <h2 className="text-xl font-display font-bold text-foreground mt-2">{selected.title}</h2>
              {selected.description && <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{selected.description}</p>}

              <div className="mt-4 space-y-2.5">
                <div className="flex items-center gap-2.5 text-sm text-foreground"><Calendar className="w-4 h-4 text-accent shrink-0" /> {fmtDate(selected.starts_at)}</div>
                {selected.location_text && <div className="flex items-center gap-2.5 text-sm text-foreground"><MapPin className="w-4 h-4 text-accent shrink-0" /> {selected.location_text}</div>}
                <div className="flex items-center gap-2.5 text-sm text-foreground">
                  <Users className="w-4 h-4 text-accent shrink-0" /> {selected.going} going{selected.capacity != null ? ` · ${t('events.spots', { count: Math.max(0, selected.capacity - selected.going) })}` : ''}
                </div>
                {selected.price > 0 && <div className="flex items-center gap-2.5 text-sm text-foreground"><span className="w-4 text-center text-accent font-bold">฿</span> {selected.price} per person</div>}
              </div>

              <div className="mt-5">
                {!selected.eligible ? (
                  <button onClick={() => { setSelected(null); navigate('/communities'); }}
                    className="w-full h-12 rounded-2xl border border-border text-sm font-bold text-muted-foreground flex items-center justify-center gap-1.5">
                    <Lock className="w-4 h-4" /> Join {selected.host} to unlock
                  </button>
                ) : (
                  <button onClick={() => toggle(selected)} disabled={busy === selected.id || (selected.capacity != null && selected.going >= selected.capacity && !selected.rsvped)}
                    className={`w-full h-12 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 transition-colors ${selected.rsvped ? 'border border-border text-muted-foreground' : 'bg-gradient-accent text-accent-foreground glow-accent'} disabled:opacity-50`}>
                    {busy === selected.id ? <Loader2 className="w-4 h-4 animate-spin" />
                      : selected.rsvped ? <><Check className="w-4 h-4" /> {t('events.going')} — tap to cancel</>
                      : (selected.capacity != null && selected.going >= selected.capacity) ? 'Full'
                      : `Join${selected.price > 0 ? ` · ฿${selected.price}` : ` · ${t('events.free')}`}`}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Events;
