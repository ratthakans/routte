import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, RotateCw, Mail, Store, MapPin, ExternalLink } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { fetchAll } from '@/lib/fetchAll';
import { downloadCsv, isHttpUrl } from '@/admin/util';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);

type Waitlist = { id: string; email: string; platform: string | null; ref: string | null; created_at: string };
type VenueReq = { id: string; name: string; city: string | null; google_url: string | null; note: string | null; status: string; created_at: string };

const WAITLIST_PAGE = 1000;

/**
 * Every waitlist signup. list_waitlist pages (p_limit, p_offset) and reports
 * the total; older databases only have the no-argument version, which stops
 * at 1000 — fall back to it so the page keeps working either way.
 */
async function loadWaitlist(): Promise<{ rows: Waitlist[]; total: number | null; error: string | null }> {
  const rows: Waitlist[] = [];
  let total: number | null = null;
  for (let offset = 0; offset < 500_000; offset += WAITLIST_PAGE) {
    const { data, error } = await rpc('list_waitlist', { p_limit: WAITLIST_PAGE, p_offset: offset });
    if (error) {
      // No paged overload deployed yet (PostgREST: function not found).
      if (offset === 0 && (error.code === 'PGRST202' || /could not find the function/i.test(error.message || ''))) {
        const legacy = await rpc('list_waitlist');
        if (legacy.error) return { rows, total, error: legacy.error.message };
        const all = (legacy.data || []) as Waitlist[];
        return { rows: all, total: all.length >= 1000 ? null : all.length, error: null };
      }
      return { rows, total, error: error.message };
    }
    // Accept { rows, total } or a row set that carries total on each row.
    const page: (Waitlist & { total?: number; total_count?: number })[] =
      Array.isArray(data) ? data : (data?.rows || []);
    const t = Array.isArray(data) ? (page[0]?.total ?? page[0]?.total_count) : (data?.total ?? data?.total_count);
    if (t != null) total = Number(t);
    rows.push(...page.map(({ total: _t, total_count: _c, ...w }) => w as Waitlist));
    if (page.length < WAITLIST_PAGE || (total != null && rows.length >= total)) break;
  }
  return { rows, total: total ?? rows.length, error: null };
}

const AdminInbox = () => {
  const navigate = useNavigate();
  const [waitlist, setWaitlist] = useState<Waitlist[]>([]);
  const [venues, setVenues] = useState<VenueReq[]>([]);
  const [waitTotal, setWaitTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [w, v] = await Promise.all([
      loadWaitlist(),
      // Read the table directly (admins can, by RLS) and page it — the
      // list_venue_requests RPC stops at 500.
      fetchAll<VenueReq>(() => (supabase as any).from('venue_requests')
        .select('*').order('created_at', { ascending: false }).order('id')),
    ]);
    if (w.error) toast.error(`Waitlist: ${w.error}`);
    if (v.error) toast.error(`Venue requests: ${v.error.message}`);
    setWaitlist(w.rows);
    setWaitTotal(w.total);
    setVenues(v.data);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const csv = () => {
    downloadCsv('routte-waitlist.csv', ['email', 'platform', 'ref', 'created_at'],
      waitlist.map((w) => [w.email, w.platform, w.ref, w.created_at]));
  };

  return (
    <div className="w-full">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-2xl font-display font-bold tracking-tight">Inbox</h1>
              <p className="text-[12px] text-muted-foreground">Incoming waitlist signups & merchant venue requests.</p>
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={load}><RotateCw className="w-4 h-4 mr-1.5" /> Refresh</Button>
        </div>

        {loading ? <div className="py-20 text-center text-muted-foreground">Loading…</div> : (
          <>
            {/* Waitlist */}
            <Card className="mt-5 bg-card/40 border-border/60">
              <CardContent className="p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2"><Mail className="w-4 h-4 text-accent" /><h2 className="text-sm font-display font-bold">App waitlist</h2><span className="text-[11px] text-muted-foreground">{waitTotal !== null && waitTotal > waitlist.length ? `showing ${waitlist.length} of ${waitTotal}` : waitTotal === null ? `${waitlist.length}+` : waitlist.length}</span></div>
                  {waitlist.length > 0 && <Button variant="outline" size="sm" onClick={csv}>Export CSV</Button>}
                </div>
                {waitlist.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-[12px]">
                      <thead className="text-muted-foreground text-left"><tr className="border-b border-border/50">
                        <th className="py-2 pr-3 font-medium">Email</th><th className="py-2 pr-3 font-medium">Platform</th><th className="py-2 pr-3 font-medium">Ref</th><th className="py-2 pr-3 font-medium">When</th>
                      </tr></thead>
                      <tbody>{waitlist.map((w) => (
                        <tr key={w.id} className="border-b border-border/30">
                          <td className="py-2 pr-3"><a href={`mailto:${w.email}`} className="text-foreground hover:text-accent">{w.email}</a></td>
                          <td className="py-2 pr-3 text-muted-foreground capitalize">{w.platform || '—'}</td>
                          <td className="py-2 pr-3 font-mono-data text-muted-foreground">{w.ref || '—'}</td>
                          <td className="py-2 pr-3 text-muted-foreground whitespace-nowrap">{new Date(w.created_at).toLocaleDateString()}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                ) : <p className="text-xs text-muted-foreground py-4 text-center">No signups yet.</p>}
              </CardContent>
            </Card>

            {/* Venue requests */}
            <Card className="mt-4 bg-card/40 border-border/60">
              <CardContent className="p-5">
                <div className="flex items-center gap-2 mb-3"><Store className="w-4 h-4 text-accent" /><h2 className="text-sm font-display font-bold">Venue requests</h2><span className="text-[11px] text-muted-foreground">{venues.length}</span></div>
                {venues.length ? (
                  <div className="space-y-2">
                    {venues.map((v) => (
                      <div key={v.id} className="rounded-xl border border-border/60 bg-card/40 p-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-display font-semibold text-foreground">{v.name}</p>
                          <p className="text-[11px] text-muted-foreground flex items-center gap-1">{v.city ? <><MapPin className="w-3 h-3" />{v.city}</> : null}</p>
                          {isHttpUrl(v.google_url) ? <a href={v.google_url} target="_blank" rel="noreferrer" className="text-[11px] text-accent inline-flex items-center gap-1 mt-0.5">Google Maps <ExternalLink className="w-3 h-3" /></a>
                            : v.google_url ? <p className="text-[11px] text-muted-foreground break-all mt-0.5">{v.google_url}</p> : null}
                        </div>
                        <div className="text-right shrink-0">
                          <span className={`text-[10px] font-mono-data uppercase px-2 py-0.5 rounded-full ${v.status === 'new' ? 'bg-amber-500/10 text-amber-400' : 'bg-secondary text-muted-foreground'}`}>{v.status}</span>
                          <p className="text-[10px] text-muted-foreground mt-1">{new Date(v.created_at).toLocaleDateString()}</p>
                        </div>
                      </div>
                    ))}
                    <p className="text-[11px] text-muted-foreground/70 pt-1">Add the venue to Points of Interest, then the merchant can claim it.</p>
                  </div>
                ) : <p className="text-xs text-muted-foreground py-4 text-center">No requests yet.</p>}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
};

export default AdminInbox;
