import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Copy, Download, PartyPopper, ExternalLink, Mail } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

type Status = 'requested' | 'confirmed' | 'waitlist' | 'declined' | 'checked_in';
interface Reg {
  id: string;
  ticket_no: number;
  full_name: string;
  email: string;
  phone: string | null;
  role: string;
  company: string | null;
  lang: 'th' | 'en';
  ref: string | null;
  status: Status;
  created_at: string;
}

const EVENT = 'cm-2026';
const ROLE_LABEL: Record<string, string> = {
  local: 'Local', guest: 'Visitor', venue: 'Venue', creator: 'Creator', press: 'Press', partner: 'Partner',
};
const STATUS_TONE: Record<Status, string> = {
  requested: 'bg-amber-500/15 text-amber-500',
  confirmed: 'bg-emerald-500/15 text-emerald-500',
  waitlist: 'bg-sky-500/15 text-sky-500',
  declined: 'bg-muted text-muted-foreground',
  checked_in: 'bg-accent/15 text-accent',
};
const pad = (n: number) => String(n).padStart(4, '0');

/**
 * Launch night guest list — registrations from routte.to/launch. Every
 * registration is a request; confirm, waitlist or decline each one, then copy
 * the confirmed emails for the details mail. On the night, check guests in.
 */
const AdminLaunch = () => {
  const [rows, setRows] = useState<Reg[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | Status>('requested');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await (supabase as any)
        .from('launch_registrations').select('*').eq('event', EVENT).order('ticket_no', { ascending: true }).limit(5000);
      if (error) toast.error(error.message);
      setRows((data || []) as Reg[]);
      setLoading(false);
    })();
  }, []);

  const count = (s: Status) => rows.filter((r) => r.status === s).length;
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => filter === 'all' || r.status === filter)
      .filter((r) => !needle || [r.full_name, r.email, r.phone, r.company, pad(r.ticket_no)].some((v) => v?.toLowerCase().includes(needle)));
  }, [rows, filter, q]);

  const setStatus = async (r: Reg, status: Status) => {
    setBusy(r.id);
    const { error } = await (supabase as any)
      .from('launch_registrations').update({ status, updated_at: new Date().toISOString() }).eq('id', r.id);
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    setRows((all) => all.map((x) => (x.id === r.id ? { ...x, status } : x)));
    // Confirming a seat sends the confirmation email (once — see launch-email).
    if (status === 'confirmed') void sendPending(true);
  };

  // Everything owed: the "received" note for anyone registered before email
  // was on, and the confirmation for every confirmed guest who hasn't had it.
  const [sending, setSending] = useState(false);
  const sendPending = async (quiet = false) => {
    setSending(true);
    const { data, error } = await supabase.functions.invoke('launch-email', { body: { mode: 'flush' } });
    setSending(false);
    if (error) { toast.error(error.message); return; }
    if (data?.reason === 'not_configured') { if (!quiet) toast('Email is not switched on yet (RESEND_API_KEY / RESEND_FROM)'); return; }
    if (!quiet || data?.sent || data?.failed) toast.success(`${data?.sent ?? 0} emails sent${data?.failed ? ` · ${data.failed} failed` : ''}`);
  };

  const copyEmails = async (s: Status) => {
    const list = rows.filter((r) => r.status === s).map((r) => r.email).join(', ');
    try {
      await navigator.clipboard.writeText(list);
      toast.success(`${count(s)} ${s} emails copied`);
    } catch { toast.error('Copy failed'); }
  };

  const exportCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['ticket', 'name', 'email', 'phone', 'role', 'company', 'lang', 'ref', 'status', 'registered'];
    const body = rows.map((r) => [pad(r.ticket_no), r.full_name, r.email, r.phone, r.role, r.company, r.lang, r.ref, r.status, r.created_at].map(esc).join(','));
    // BOM so Excel opens Thai names correctly.
    const blob = new Blob(['﻿' + [head.join(','), ...body].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `routte-launch-${EVENT}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="w-full">
      <div className="max-w-5xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex items-end justify-between gap-4 flex-wrap">
          <div>
            <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Launch · 7 Nov · One Nimman</p>
            <h1 className="font-display font-bold text-3xl text-foreground">Launch night guests</h1>
            <p className="text-sm text-muted-foreground mt-1">Registrations from routte.to/launch. Each one is a request until you confirm it.</p>
          </div>
          <a href="https://routte.to/launch" target="_blank" rel="noreferrer" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
            Open the invitation <ExternalLink className="w-3 h-3" />
          </a>
        </motion.div>

        {loading ? (
          <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
              {([['Registered', rows.length], ['Requested', count('requested')], ['Confirmed', count('confirmed')], ['Waitlist', count('waitlist')], ['Checked in', count('checked_in')]] as const).map(([label, n]) => (
                <div key={label} className="surface-1 border hairline rounded-xl p-4">
                  <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">{label}</p>
                  <p className="text-3xl font-display font-bold mt-1 tabular-nums">{n}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 mb-3">
              <Button size="sm" onClick={() => copyEmails('confirmed')} disabled={!count('confirmed')} className="gap-2"><Copy className="w-3.5 h-3.5" /> Copy confirmed emails</Button>
              <Button size="sm" variant="outline" onClick={exportCsv} disabled={!rows.length} className="gap-2"><Download className="w-3.5 h-3.5" /> Export CSV</Button>
              <Button size="sm" variant="outline" onClick={() => sendPending()} disabled={sending || !rows.length} className="gap-2">{sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />} Send pending emails</Button>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, phone, ticket…"
                className="ml-auto h-9 w-full sm:w-64 px-3 rounded-lg bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/30" />
            </div>

            <div className="flex gap-1 mb-3 flex-wrap">
              {(['requested', 'confirmed', 'waitlist', 'declined', 'checked_in', 'all'] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)}
                  className={`px-3 h-8 rounded-full text-xs font-mono-data uppercase tracking-wider ${filter === f ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                  {f.replace('_', ' ')}
                </button>
              ))}
            </div>

            {shown.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <PartyPopper className="w-10 h-10 mx-auto mb-3 opacity-50" />
                <p className="text-sm">{rows.length ? 'No one in this list.' : 'No registrations yet. Share routte.to/launch.'}</p>
              </div>
            ) : (
              <div className="surface-1 border hairline rounded-xl divide-y hairline">
                {shown.map((r) => (
                  <div key={r.id} className="flex items-start gap-3 px-4 py-3 flex-wrap sm:flex-nowrap">
                    <span className="font-mono-data text-xs text-muted-foreground tabular-nums pt-0.5 w-12 shrink-0">{pad(r.ticket_no)}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground">
                        <strong>{r.full_name}</strong>
                        <span className="text-muted-foreground"> · {r.email}</span>
                        {r.phone && <span className="text-muted-foreground"> · {r.phone}</span>}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {ROLE_LABEL[r.role] ?? r.role}{r.company ? ` · ${r.company}` : ''} · {r.lang.toUpperCase()}
                        {r.ref ? ` · ref ${r.ref}` : ''} · {new Date(r.created_at).toLocaleString()}
                      </p>
                    </div>
                    <Badge className={`text-[9px] uppercase shrink-0 border-0 ${STATUS_TONE[r.status]}`}>{r.status.replace('_', ' ')}</Badge>
                    <div className="flex gap-1 shrink-0">
                      {r.status !== 'confirmed' && r.status !== 'checked_in' && (
                        <Button size="sm" disabled={busy === r.id} onClick={() => setStatus(r, 'confirmed')}>Confirm</Button>
                      )}
                      {r.status === 'confirmed' && (
                        <Button size="sm" disabled={busy === r.id} onClick={() => setStatus(r, 'checked_in')}>Check in</Button>
                      )}
                      {r.status === 'requested' && (
                        <Button size="sm" variant="outline" disabled={busy === r.id} onClick={() => setStatus(r, 'waitlist')}>Waitlist</Button>
                      )}
                      {r.status !== 'declined' && r.status !== 'checked_in' && (
                        <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => setStatus(r, 'declined')}>Decline</Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AdminLaunch;
