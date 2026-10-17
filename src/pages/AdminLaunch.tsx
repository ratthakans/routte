import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Copy, Download, PartyPopper, ExternalLink, Mail, ScanLine, Settings2 } from 'lucide-react';
import LaunchDoor from '@/components/LaunchDoor';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { downloadCsv, invokeErrorMessage } from '@/admin/util';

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
  checkin_code: string;
  checked_in_at: string | null;
}

type Details = { capacity: number | null; doors_at: string | null; starts_at: string | null; programme: string[]; dress: string | null; travel: string | null; published: boolean };

// Times are entered as HH:MM on the night itself (19 Dec, Bangkok).
const toIso = (hhmm: string) => (/^\d{1,2}:\d{2}$/.test(hhmm) ? new Date(`2026-12-19T${hhmm.padStart(5, '0')}:00+07:00`).toISOString() : null);
const toHhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Bangkok' }) : '');

/**
 * What routte.to/launch shows once decided. Until "Publish" is on, the page
 * keeps saying "coming soon"; the moment it is, the page and every guest's
 * ticket show it.
 */
const LaunchSettings = ({ onSaved }: { onSaved: (d: Details) => void }) => {
  const [d, setD] = useState<Details | null>(null);
  const [f, setF] = useState({ capacity: '', doors: '', starts: '', programme: '', dress: '', travel: '', published: false });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    (supabase as any).from('launch_events').select('*').eq('event', EVENT).maybeSingle().then(({ data }: { data: Details | null }) => {
      if (!data) return;
      setD(data); onSaved(data);
      setF({ capacity: data.capacity ? String(data.capacity) : '', doors: toHhmm(data.doors_at), starts: toHhmm(data.starts_at),
        programme: (data.programme || []).join('\n'), dress: data.dress || '', travel: data.travel || '', published: data.published });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => {
    const cap = f.capacity.trim() ? Number(f.capacity) : null;
    if (cap !== null && (!Number.isInteger(cap) || cap < 1)) { toast.error('Capacity must be a whole number'); return; }
    const patch = {
      capacity: cap, doors_at: toIso(f.doors.trim()), starts_at: toIso(f.starts.trim()),
      programme: f.programme.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 12),
      dress: f.dress.trim() || null, travel: f.travel.trim() || null, published: f.published, updated_at: new Date().toISOString(),
    };
    setSaving(true);
    const { error } = await (supabase as any).from('launch_events').update(patch).eq('event', EVENT);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    const next = { ...(d as Details), ...patch };
    setD(next); onSaved(next);
    toast.success(f.published ? 'Saved — live on routte.to/launch and every ticket' : 'Saved — not published yet');
  };
  const input = 'w-full h-9 px-3 rounded-lg bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/30';
  return (
    <div className="surface-1 border hairline rounded-xl p-4 mb-4 space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <label className="text-[11px] text-muted-foreground">Seats<input value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} inputMode="numeric" placeholder="e.g. 150" className={`${input} mt-1`} /></label>
        <label className="text-[11px] text-muted-foreground">Doors (HH:MM)<input value={f.doors} onChange={(e) => setF({ ...f, doors: e.target.value })} placeholder="18:00" className={`${input} mt-1`} /></label>
        <label className="text-[11px] text-muted-foreground">Starts (HH:MM)<input value={f.starts} onChange={(e) => setF({ ...f, starts: e.target.value })} placeholder="19:00" className={`${input} mt-1`} /></label>
      </div>
      <label className="block text-[11px] text-muted-foreground">Programme — one line each
        <textarea value={f.programme} onChange={(e) => setF({ ...f, programme: e.target.value })} rows={4} className="w-full mt-1 p-3 rounded-lg bg-background border border-border text-sm" placeholder={'18:00 ประตูเปิด\n19:00 Keynote\n19:30 ลองใช้ Routte กับ Routte 100'} />
      </label>
      <div className="grid sm:grid-cols-2 gap-2">
        <label className="text-[11px] text-muted-foreground">Dress<input value={f.dress} onChange={(e) => setF({ ...f, dress: e.target.value })} maxLength={300} className={`${input} mt-1`} /></label>
        <label className="text-[11px] text-muted-foreground">Getting there / parking<input value={f.travel} onChange={(e) => setF({ ...f, travel: e.target.value })} maxLength={600} className={`${input} mt-1`} /></label>
      </div>
      <div className="flex items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} /> Publish on routte.to/launch</label>
        <Button size="sm" onClick={save} disabled={saving}>{saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Save'}</Button>
      </div>
    </div>
  );
};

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
  const [door, setDoor] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [details, setDetails] = useState<Details | null>(null);

  const load = async () => {
    // Paged — PostgREST returns at most 1000 rows whatever .limit() says, so
    // guest 1001 onward was missing from the list and the door search.
    const { data, error } = await fetchAll(() => (supabase as any)
      .from('launch_registrations').select('*').eq('event', EVENT).order('ticket_no', { ascending: true }));
    if (error) toast.error(error.message);
    setRows((data || []) as Reg[]);
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);
  const seatsTaken = rows.filter((r) => r.status === 'confirmed' || r.status === 'checked_in').length;

  const count = (s: Status) => rows.filter((r) => r.status === s).length;
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => filter === 'all' || r.status === filter)
      .filter((r) => !needle || [r.full_name, r.email, r.phone, r.company, pad(r.ticket_no)].some((v) => v?.toLowerCase().includes(needle)));
  }, [rows, filter, q]);

  const setStatus = async (r: Reg, status: Status) => {
    // Confirming past the room's size is allowed (people drop out) — but never by accident.
    if (status === 'confirmed' && details?.capacity && seatsTaken >= details.capacity
        && !window.confirm(`All ${details.capacity} seats are taken. Confirm ${r.full_name} anyway?`)) return;
    // Decline sits one button from Confirm and frees the guest's seat.
    if (status === 'declined' && !window.confirm(`Decline ${r.full_name} (Nº ${pad(r.ticket_no)})?`)) return;
    setBusy(r.id);
    const { error } = await (supabase as any)
      .from('launch_registrations').update({ status, updated_at: new Date().toISOString(), ...(status === 'checked_in' ? { checked_in_at: new Date().toISOString() } : {}) }).eq('id', r.id);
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
    // invoke resolves with { error } (403, 500…) instead of throwing; the
    // reason is in the body. Never report success unless the function said so.
    const err = await invokeErrorMessage(error, data);
    if (err) { toast.error(`Emails not sent: ${err}`); return; }
    if (data?.reason === 'not_configured') { if (!quiet) toast.error('Email is not switched on yet (RESEND_API_KEY / RESEND_FROM)'); return; }
    const sent = Number(data?.sent ?? 0);
    const failed = Number(data?.failed ?? 0);
    const more = data?.more ? ' · more owed, run again' : '';
    if (failed) toast.error(`${sent} emails sent · ${failed} failed${more}`);
    else if (sent || !quiet) toast.success(`${sent} emails sent${more}`);
  };

  const copyEmails = async (s: Status) => {
    const list = rows.filter((r) => r.status === s).map((r) => r.email).join(', ');
    try {
      await navigator.clipboard.writeText(list);
      toast.success(`${count(s)} ${s} emails copied`);
    } catch { toast.error('Copy failed'); }
  };

  const exportCsv = () => {
    const head = ['ticket', 'name', 'email', 'phone', 'role', 'company', 'lang', 'ref', 'status', 'registered'];
    downloadCsv(`routte-launch-${EVENT}.csv`, head,
      rows.map((r) => [pad(r.ticket_no), r.full_name, r.email, r.phone, r.role, r.company, r.lang, r.ref, r.status, r.created_at]));
  };

  return (
    <div className="w-full">
      <div className="max-w-5xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6 flex items-end justify-between gap-4 flex-wrap">
          <div>
            <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Launch · 19 Dec · One Nimman</p>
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
            <div className="flex flex-wrap gap-2 mb-3">
              <Button size="sm" onClick={() => setDoor(true)} className="gap-2"><ScanLine className="w-3.5 h-3.5" /> Door check-in</Button>
              <Button size="sm" variant="outline" onClick={() => setShowSettings((v) => !v)} className="gap-2"><Settings2 className="w-3.5 h-3.5" /> Event details {details?.published ? '· published' : '· not published'}</Button>
            </div>
            <div className={showSettings ? '' : 'hidden'}><LaunchSettings onSaved={setDetails} /></div>
            {details?.capacity ? (
              <div className="mb-4">
                <div className="flex items-baseline justify-between text-[12px]"><span className="text-muted-foreground">Seats confirmed</span><span className="font-mono-data tabular-nums">{seatsTaken} / {details.capacity}</span></div>
                <div className="mt-1 h-2 rounded-full bg-border overflow-hidden"><div className={`h-full ${seatsTaken >= details.capacity ? 'bg-destructive' : 'bg-gradient-accent'}`} style={{ width: `${Math.min(100, (seatsTaken / details.capacity) * 100)}%` }} /></div>
              </div>
            ) : null}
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
                        {r.checked_in_at ? ` · in at ${new Date(r.checked_in_at).toLocaleTimeString()}` : ''}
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
      {door && (
        <LaunchDoor
          guests={rows.map((r) => ({ ticket_no: r.ticket_no, full_name: r.full_name, checkin_code: r.checkin_code, status: r.status }))}
          onClose={() => setDoor(false)}
          onChanged={() => void load()}
        />
      )}
    </div>
  );
};

export default AdminLaunch;
