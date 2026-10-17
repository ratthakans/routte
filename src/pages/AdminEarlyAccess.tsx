import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Copy, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { fetchAll } from '@/lib/fetchAll';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface Signup {
  id: string;
  email: string;
  name: string | null;
  city: string | null;
  why: string | null;
  source: string | null;
  status: 'new' | 'invited' | 'declined';
  created_at: string;
}

const TARGET = 100;

/**
 * Routte 100 — the founding explorers who use Routte for real through
 * October and become the Routte Guides at the launch. Sign-ups come from
 * routte.to; inviting someone here marks them for the TestFlight list.
 */
const AdminEarlyAccess = () => {
  const [rows, setRows] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  // Until the migration lands, routte.to files Routte 100 sign-ups into the
  // general waitlist tagged 'routte100'. Show them so none are missed.
  const [fallback, setFallback] = useState<{ email: string; created_at: string }[]>([]);
  const [filter, setFilter] = useState<'all' | Signup['status']>('new');
  const [busy, setBusy] = useState<string | null>(null);
  // Invited = Pro until 31 Jan 2027, on the account with the same email. This is
  // what tells the team whether that has actually landed.
  const [accounts, setAccounts] = useState<Record<string, { has_account: boolean; pro_until: string | null; provider: string | null }>>({});
  const loadAccounts = async () => {
    const { data } = await (supabase.rpc as any)('admin_routte100_accounts');
    const map: typeof accounts = {};
    for (const a of (data || []) as any[]) map[String(a.email).toLowerCase()] = a;
    setAccounts(map);
  };

  const load = async () => {
    // Paged — PostgREST caps every response at 1000 rows, .limit(2000) or not.
    const { data, error } = await fetchAll(() => (supabase as any)
      .from('early_access_signups').select('*').order('created_at', { ascending: true }).order('id'));
    if (error) {
      if (/does not exist|could not find/i.test(error.message)) {
        setMissingTable(true);
        const { data: wl } = await (supabase.rpc as any)('list_waitlist');
        setFallback(((wl || []) as any[]).filter((w) => w.ref === 'routte100').map((w) => ({ email: w.email, created_at: w.created_at })));
      } else toast.error(error.message);
      setLoading(false);
      return;
    }
    setRows((data || []) as Signup[]);
    setLoading(false);
  };

  useEffect(() => { load(); loadAccounts(); }, []);

  const invited = rows.filter((r) => r.status === 'invited');
  const shown = useMemo(() => (filter === 'all' ? rows : rows.filter((r) => r.status === filter)), [rows, filter]);

  const setStatus = async (r: Signup, status: Signup['status']) => {
    // "Not now" on someone already invited isn't a soft no — it takes back the
    // Routte 100 Pro they were given.
    if (r.status === 'invited' && status === 'declined'
        && !window.confirm(`${r.name || r.email} is already invited. Moving them to "Not now" revokes their Routte 100 Pro access. Continue?`)) return;
    setBusy(r.id);
    const { error } = await (supabase as any).from('early_access_signups').update({ status }).eq('id', r.id);
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    setRows((all) => all.map((x) => (x.id === r.id ? { ...x, status } : x)));
    loadAccounts();
  };

  const copyInvited = async () => {
    const list = invited.map((r) => r.email).join(', ');
    try {
      await navigator.clipboard.writeText(list);
      toast.success(`${invited.length} emails copied — paste into TestFlight → External Testers`);
    } catch {
      toast.error('Copy failed');
    }
  };

  return (
    <div className="w-full">
      <div className="max-w-5xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Launch</p>
          <h1 className="font-display font-bold text-3xl text-foreground">Routte 100</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Founding explorers for the closed loop, 1 Oct – 9 Nov. They become the Routte Guides at the launch.
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Inviting someone gives Pro until 31 Jan 2027 to the account with the same email — now if they have one, or the moment they sign up.
            Ask them to sign in with that email (Apple's “Hide my email” gives a different address).
          </p>
        </motion.div>

        {missingTable ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
              Apply <code>supabase/migrations/20260923120000_experience_network.sql</code> to manage sign-ups here. Until then they are saved to the waitlist, tagged routte100:
            </div>
            {fallback.length > 0 && (
              <div className="surface-1 border hairline rounded-xl divide-y hairline">
                {fallback.map((f) => (
                  <div key={f.email} className="px-4 py-2.5 text-sm flex justify-between"><span>{f.email}</span><span className="text-[11px] font-mono-data text-muted-foreground">{new Date(f.created_at).toLocaleDateString()}</span></div>
                ))}
              </div>
            )}
          </div>
        ) : loading ? (
          <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>
        ) : (
          <>
            <div className="surface-1 border hairline rounded-xl p-5 mb-4 flex items-end justify-between gap-4 flex-wrap">
              <div>
                <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">Invited</p>
                <p className="text-4xl font-display font-bold mt-1"><span className="text-accent">{invited.length}</span><span className="text-muted-foreground text-2xl"> / {TARGET}</span></p>
                <p className="text-xs text-muted-foreground mt-1">{rows.length} signed up · {rows.filter((r) => r.status === 'new').length} waiting</p>
              </div>
              <Button onClick={copyInvited} disabled={!invited.length} className="gap-2"><Copy className="w-4 h-4" /> Copy invited emails</Button>
            </div>

            <div className="flex gap-1 mb-3">
              {(['new', 'invited', 'declined', 'all'] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)}
                  className={`px-3 h-8 rounded-full text-xs font-mono-data uppercase tracking-wider ${filter === f ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                  {f}
                </button>
              ))}
            </div>

            {shown.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <Users className="w-10 h-10 mx-auto mb-3 opacity-50" />
                <p className="text-sm">No one here yet.</p>
              </div>
            ) : (
              <div className="surface-1 border hairline rounded-xl divide-y hairline">
                {shown.map((r) => (
                  <div key={r.id} className="flex items-start gap-3 px-4 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-foreground">
                        <strong>{r.name || r.email}</strong>
                        {r.name && <span className="text-muted-foreground"> · {r.email}</span>}
                        {r.city && <span className="text-muted-foreground"> · {r.city}</span>}
                      </p>
                      {r.why && <p className="text-xs text-muted-foreground mt-0.5">“{r.why}”</p>}
                      <p className="text-[10px] font-mono-data text-muted-foreground mt-0.5">{new Date(r.created_at).toLocaleDateString()}{r.source ? ` · ${r.source}` : ''}</p>
                      {r.status === 'invited' && (() => {
                        const acc = accounts[r.email.toLowerCase()];
                        if (!acc?.has_account) return <p className="text-[11px] text-amber-500 mt-1">No account yet — Pro turns on when they sign up with this email</p>;
                        if (acc.pro_until) return <p className="text-[11px] text-emerald-500 mt-1">Pro on{acc.provider === 'routte100' ? ` until ${new Date(acc.pro_until).toLocaleDateString()}` : ` (their own ${acc.provider} plan)`}</p>;
                        return <p className="text-[11px] text-red-500 mt-1">Has an account but Pro is off</p>;
                      })()}
                    </div>
                    <Badge variant={r.status === 'invited' ? 'default' : 'secondary'} className="text-[9px] uppercase shrink-0">{r.status}</Badge>
                    <div className="flex gap-1 shrink-0">
                      {r.status !== 'invited' && (
                        <Button size="sm" disabled={busy === r.id || invited.length >= TARGET} onClick={() => setStatus(r, 'invited')}>Invite</Button>
                      )}
                      {r.status !== 'declined' && (
                        <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => setStatus(r, 'declined')}>Not now</Button>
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

export default AdminEarlyAccess;
