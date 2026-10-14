import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, CheckCircle2, XCircle, Loader2, Inbox, Pause, Play } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { escHtml, invokeErrorMessage } from '@/admin/util';

interface DealRow {
  id: string;
  title: string | null;
  kind: string;
  base_value: any;
  required_badges: string[];
  limit_per_day: number;
  status: string;
  admin_note: string | null;
  created_at: string;
  pois?: { name: string; city: string | null };
  deal_badge_overrides?: { value: any; badges?: { icon: string; name: string } }[];
}

const TABS = ['pending', 'published', 'paused', 'rejected'] as const;
type Tab = typeof TABS[number];

const describe = (v: any): string => {
  if (v && typeof v === 'object') {
    if ('pct' in v) return `${v.pct}% off`;
    if ('item' in v) return `Free ${v.item}`;
  }
  return 'perk';
};

const DONE: Record<'approve' | 'reject' | 'pause' | 'unpause', string> = {
  approve: 'approved', reject: 'rejected', pause: 'paused', unpause: 'unpaused',
};

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
const from = (t: string) => (supabase.from as any)(t);

const AdminDeals = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('pending');
  const [rows, setRows] = useState<DealRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    const { data, error } = await from('deals')
      .select('id,title,kind,base_value,required_badges,limit_per_day,status,admin_note,created_at, pois(name,city), deal_badge_overrides(value, badges(icon,name))')
      .eq('status', tab)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) { toast.error(error.message); setLoading(false); return; }
    setRows((data || []) as DealRow[]);
    setLoading(false);
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [tab]);

  const act = async (d: DealRow, action: 'approve' | 'reject' | 'pause' | 'unpause') => {
    setBusyId(d.id);
    const { data, error } = await rpc('review_deal', { p_deal_id: d.id, p_action: action, p_reason: notes[d.id] || null });
    setBusyId(null);
    if (error) { toast.error(error.message); return; }
    if (data?.ok === false) { toast.error(data.reason || 'Failed'); return; }
    toast.success(`Deal ${DONE[action]}`);
    // Notify the merchant on approve/reject (no-ops until RESEND_API_KEY is set).
    if ((action === 'approve' || action === 'reject') && data?.email) {
      const live = action === 'approve';
      const subject = live ? 'Your Routte perk is live 🎉' : 'Update on your Routte perk';
      // Title, venue and note are typed by merchants/admins — escape before
      // they go into the HTML.
      const title = escHtml(data.title);
      const venue = data.venue ? escHtml(data.venue) : '';
      const note = notes[d.id] ? escHtml(notes[d.id]) : '';
      const html = live
        ? `<p>Good news — your perk <b>${title}</b>${venue ? ` at ${venue}` : ''} is now live for Routte members and will start appearing in the app.</p><p>— Routte</p>`
        : `<p>Your perk <b>${title}</b> wasn't approved this time${note ? `: <i>${note}</i>` : '.'}</p><p>You can edit and resubmit it from the partner app.</p><p>— Routte</p>`;
      // invoke resolves with { error } rather than throwing — check it, or a
      // failed merchant email is never noticed.
      void supabase.functions.invoke('send-email', { body: { to: data.email, subject, html } })
        .then(async ({ data: res, error: err }) => {
          const msg = await invokeErrorMessage(err, res);
          if (msg) toast.error(`Merchant email not sent: ${msg}`);
          else if (res?.sent === false) toast.error(`Merchant email not sent${res.reason === 'not_configured' ? ' — email is not switched on (RESEND_API_KEY)' : ''}`);
        }, (e) => toast.error(`Merchant email not sent: ${e?.message || e}`));
    }
    load();
  };

  return (
    <div className="w-full">
      <div className="max-w-6xl mx-auto">

        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Moderation</p>
          <h1 className="font-display font-bold text-3xl text-foreground">Perks & deals</h1>
          <p className="text-sm text-muted-foreground mt-1">Approve merchant perks before they go live. Pause anything that misbehaves.</p>
        </motion.div>

        <div className="flex gap-1 mb-4 border-b hairline">
          {TABS.map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={`relative px-4 py-2 text-xs font-mono-data uppercase tracking-[0.18em] ${tab === t ? 'text-accent' : 'text-muted-foreground hover:text-foreground'}`}>
              {t}
              {tab === t && <motion.span layoutId="deals-tab" className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" />}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Inbox className="w-10 h-10 mx-auto mb-3 opacity-50" />
            <p className="text-sm">No {tab} deals.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((d) => (
              <div key={d.id} className="surface-1 border hairline rounded-xl p-5">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display font-bold text-lg text-foreground truncate">{d.title || 'Member perk'}</h3>
                      <Badge variant={d.status === 'pending' ? 'secondary' : d.status === 'published' ? 'default' : 'destructive'} className="text-[9px] uppercase">{d.status}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {d.pois?.name || 'Venue'}{d.pois?.city && <> · {d.pois.city}</>}
                    </p>
                  </div>
                  <span className="text-[10px] font-mono-data text-muted-foreground shrink-0">{new Date(d.created_at).toLocaleString()}</span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                  <span className="px-2.5 py-1 rounded-full bg-coral-light text-accent text-[11px] font-bold">{describe(d.base_value)}</span>
                  <span className="text-[11px] text-muted-foreground">· limit {d.limit_per_day}/day</span>
                  {d.required_badges?.length > 0 && <span className="text-[11px] text-muted-foreground">· {d.required_badges.length} badge required</span>}
                  {(d.deal_badge_overrides || []).map((o, i) => (
                    <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full surface-2 border border-border text-[10px] text-muted-foreground">
                      <span>{o.badges?.icon ?? '🎫'}</span> {describe(o.value)}
                    </span>
                  ))}
                </div>

                {d.admin_note && <p className="text-[11px] text-muted-foreground mb-3">Note: {d.admin_note}</p>}

                <div className="space-y-2 pt-3 border-t hairline">
                  {tab === 'pending' && (
                    <Textarea rows={2} placeholder="Optional note (shown to the merchant on reject)…"
                      value={notes[d.id] || ''} onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })} />
                  )}
                  <div className="flex gap-2 justify-end">
                    {tab === 'pending' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => act(d, 'reject')} disabled={busyId === d.id}>
                          <XCircle className="w-4 h-4 mr-1" /> Reject
                        </Button>
                        <Button size="sm" onClick={() => act(d, 'approve')} disabled={busyId === d.id}>
                          {busyId === d.id ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-1" />} Approve
                        </Button>
                      </>
                    )}
                    {tab === 'published' && (
                      <Button size="sm" variant="outline" onClick={() => act(d, 'pause')} disabled={busyId === d.id}>
                        <Pause className="w-4 h-4 mr-1" /> Pause
                      </Button>
                    )}
                    {tab === 'paused' && (
                      <Button size="sm" onClick={() => act(d, 'unpause')} disabled={busyId === d.id}>
                        <Play className="w-4 h-4 mr-1" /> Republish
                      </Button>
                    )}
                    {tab === 'rejected' && (
                      <Button size="sm" onClick={() => act(d, 'approve')} disabled={busyId === d.id}>
                        <CheckCircle2 className="w-4 h-4 mr-1" /> Approve
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDeals;
