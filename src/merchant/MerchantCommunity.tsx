import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Users, Loader2, Plus, Calendar, MapPin, Lock, X, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import {
  getMyAdminCommunities, getCommunityEvents, createCommunityEvent, cancelCommunityEvent, getCorporate,
  type AdminCommunity, type CommEvent, type Corporate,
} from '@/lib/communityAdmin';

const MerchantCommunity = () => {
  const navigate = useNavigate();
  const [comms, setComms] = useState<AdminCommunity[]>([]);
  const [active, setActive] = useState<AdminCommunity | null>(null);
  const [events, setEvents] = useState<CommEvent[]>([]);
  const [corp, setCorp] = useState<Corporate | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: '', date: '', location: '', capacity: '', membersOnly: true });

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login', { replace: true }); return; }
      const cs = await getMyAdminCommunities(user.id);
      setComms(cs); setActive(cs[0] ?? null);
      setLoading(false);
    })();
  }, [navigate]);

  const loadEvents = useCallback(async (c: AdminCommunity) => setEvents(await getCommunityEvents(c.id)), []);
  useEffect(() => { if (active) { loadEvents(active); getCorporate(active.id).then(setCorp).catch(() => setCorp(null)); } }, [active, loadEvents]);

  const submit = async () => {
    if (!active) return;
    if (!form.title.trim() || !form.date) { toast.error('Add a title and date.'); return; }
    setBusy(true);
    const res = await createCommunityEvent(active.id, {
      title: form.title.trim(), starts_at: new Date(form.date).toISOString(),
      location_text: form.location.trim(), capacity: form.capacity ? +form.capacity : null, membersOnly: form.membersOnly,
    });
    setBusy(false);
    if (!res.ok) { toast.error(res.error || 'Could not create.'); return; }
    toast.success('Event published');
    setCreating(false); setForm({ title: '', date: '', location: '', capacity: '', membersOnly: true });
    loadEvents(active);
  };

  const cancel = async (e: CommEvent) => {
    setBusy(true);
    const res = await cancelCommunityEvent(e.id);
    setBusy(false);
    if (!res.ok) { toast.error(res.error || 'Failed'); return; }
    toast('Event cancelled'); if (active) loadEvents(active);
  };

  if (loading) return <div className="min-h-screen bg-background flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;

  if (!active) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center px-8 text-center">
        <Users className="w-12 h-12 text-muted-foreground opacity-50" />
        <p className="text-sm text-muted-foreground mt-3">You don't manage any community yet.</p>
        <button onClick={() => navigate(-1)} className="mt-4 px-5 h-11 rounded-xl border border-border text-foreground text-sm font-semibold">Back</button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="w-full max-w-lg mx-auto px-5">
        <header className="flex items-center gap-3 pt-5">
          <button onClick={() => navigate(-1)} className="w-9 h-9 -ml-1 flex items-center justify-center text-muted-foreground hover:text-foreground" aria-label="Back"><ArrowLeft className="w-5 h-5" /></button>
          <h1 className="font-display font-bold text-lg text-foreground">Community</h1>
        </header>

        {/* community selector */}
        {comms.length > 1 && (
          <div className="flex flex-wrap gap-1.5 mt-4">
            {comms.map((c) => (
              <button key={c.id} onClick={() => setActive(c)}
                className={`px-3 h-9 rounded-full border text-[12px] font-bold ${active.id === c.id ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-muted-foreground'}`}>
                {c.icon} {c.name}
              </button>
            ))}
          </div>
        )}

        <div className="mt-4 rounded-2xl border border-border surface-2 p-4 flex items-center gap-3">
          <div className="text-3xl">{active.icon}</div>
          <div className="flex-1">
            <p className="text-sm font-display font-bold text-foreground">{active.name}</p>
            <p className="text-[11px] text-muted-foreground flex items-center gap-1"><Users className="w-3 h-3" />{active.members} member{active.members === 1 ? '' : 's'}</p>
          </div>
        </div>

        {/* Corporate seats */}
        {corp && (
          <div className="mt-3 rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/10 to-transparent p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent">Corporate seats</p>
                <p className="text-sm font-display font-bold text-foreground mt-1">{corp.seats_used} / {corp.seats_total} used</p>
              </div>
              <span className="text-[11px] text-muted-foreground">grants <span className="text-accent font-bold">{corp.tier_granted === 'vip' ? 'Vanguard' : 'Routter'}</span></span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-secondary overflow-hidden">
              <div className="h-full bg-gradient-accent" style={{ width: `${Math.min(100, (corp.seats_used / Math.max(1, corp.seats_total)) * 100)}%` }} />
            </div>
            <p className="text-[10px] text-muted-foreground mt-2">Employees who verify their work email are auto-upgraded, up to your seat cap.</p>
          </div>
        )}

        <div className="flex items-center justify-between mt-6 mb-2">
          <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">Events</h2>
          <button onClick={() => setCreating(true)} className="inline-flex items-center gap-1.5 px-4 h-9 rounded-full bg-gradient-accent text-accent-foreground font-bold text-[12px]"><Plus className="w-3.5 h-3.5" /> New</button>
        </div>

        {events.length === 0 ? (
          <div className="text-center py-10 rounded-2xl border border-dashed border-border"><p className="text-xs text-muted-foreground">No events yet.</p></div>
        ) : (
          <div className="space-y-2.5">
            {events.map((e) => (
              <div key={e.id} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-display font-bold text-foreground">{e.title}</p>
                  <span className={`text-[10px] font-mono-data uppercase px-2 py-0.5 rounded-full ${e.status === 'published' ? 'text-emerald-400 bg-emerald-500/10' : 'text-muted-foreground bg-secondary'}`}>{e.status}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{new Date(e.starts_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                  {e.location_text && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{e.location_text}</span>}
                  {e.members_only && <span className="flex items-center gap-1 text-accent"><Lock className="w-3 h-3" />members</span>}
                </div>
                {e.status === 'published' && (
                  <button onClick={() => cancel(e)} disabled={busy} className="mt-3 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-destructive"><Trash2 className="w-3 h-3" /> Cancel event</button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* create sheet */}
      {creating && (
        <div className="fixed inset-0 z-[65] bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center" onClick={() => setCreating(false)}>
          <div className="w-full max-w-lg bg-card rounded-t-3xl md:rounded-3xl p-5 pb-8 safe-area-bottom space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-bold text-foreground">New event · {active.name}</h3>
              <button onClick={() => setCreating(false)} className="w-8 h-8 flex items-center justify-center text-muted-foreground"><X className="w-4 h-4" /></button>
            </div>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Event title" className="w-full h-12 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <input type="datetime-local" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="w-full h-12 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Location (optional)" className="w-full h-12 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <input type="number" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} placeholder="Capacity (optional)" className="w-full h-12 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            <button onClick={() => setForm({ ...form, membersOnly: !form.membersOnly })} className={`w-full h-11 rounded-xl border text-[12px] font-bold flex items-center justify-center gap-1.5 ${form.membersOnly ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-muted-foreground'}`}>
              <Lock className="w-3.5 h-3.5" /> {form.membersOnly ? 'Members only' : 'Open to everyone'}
            </button>
            <button onClick={submit} disabled={busy} className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Publish event'}</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MerchantCommunity;
