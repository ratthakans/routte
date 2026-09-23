import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Radio, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

interface LiveRow {
  id: string;
  poi_id: string;
  kind: string;
  note: string | null;
  city: string | null;
  created_at: string;
  expires_at: string;
  poi_name?: string;
}

const LABEL: Record<string, string> = {
  special: 'Special today', live_music: 'Live music', quiet: 'Quiet now',
  busy: 'Busy now', closing_early: 'Closing early', sold_out: 'Sold out',
};

/**
 * Live signals — what venues are telling travellers right now, across every
 * city. The engine reads these on every Routte, so a wrong one ("sold out" left
 * on by mistake takes a venue out of every route) is worth ending from here.
 */
const AdminLive = () => {
  const [rows, setRows] = useState<LiveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [missingTable, setMissingTable] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = async () => {
    const { data, error } = await (supabase as any)
      .from('poi_live_updates').select('*')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }).limit(300);
    if (error) {
      if (/does not exist|could not find/i.test(error.message)) setMissingTable(true);
      else toast.error(error.message);
      setLoading(false);
      return;
    }
    const live = (data || []) as LiveRow[];
    const ids = Array.from(new Set(live.map((r) => r.poi_id)));
    if (ids.length) {
      const { data: pois } = await supabase.from('pois').select('id,name').in('id', ids);
      const map = new Map((pois || []).map((p: any) => [p.id, p.name]));
      live.forEach((r) => { r.poi_name = map.get(r.poi_id); });
    }
    setRows(live);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // Signals arrive while a curator watches — especially on launch night.
    const ch = supabase.channel('admin-live')
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'poi_live_updates' }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const end = async (r: LiveRow) => {
    setBusy(r.id);
    const { error } = await (supabase.rpc as any)('clear_live_update', { p_id: r.id });
    setBusy(null);
    if (error) { toast.error(error.message); return; }
    load();
  };

  const byCity = rows.reduce<Record<string, LiveRow[]>>((acc, r) => {
    const k = r.city || 'Unknown city';
    (acc[k] ||= []).push(r);
    return acc;
  }, {});

  return (
    <div className="w-full">
      <div className="max-w-5xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Network</p>
          <h1 className="font-display font-bold text-3xl text-foreground">Live now</h1>
          <p className="text-sm text-muted-foreground mt-1">Signals venues have posted that are still showing to travellers.</p>
        </motion.div>

        {missingTable ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
            Apply <code>supabase/migrations/20260923120000_experience_network.sql</code> to switch live signals on.
          </div>
        ) : loading ? (
          <div className="text-center py-12 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading…</div>
        ) : rows.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <Radio className="w-10 h-10 mx-auto mb-3 opacity-50" />
            <p className="text-sm">No venue has anything live right now.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {Object.entries(byCity).map(([city, list]) => (
              <section key={city}>
                <h2 className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground mb-2">{city} · {list.length}</h2>
                <div className="surface-1 border hairline rounded-xl divide-y hairline">
                  {list.map((r) => (
                    <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                      <span className={`w-2 h-2 rounded-full ${r.kind === 'sold_out' ? 'bg-destructive' : r.kind === 'busy' || r.kind === 'closing_early' ? 'bg-amber-500' : 'bg-accent'} animate-pulse`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-foreground truncate"><strong>{r.poi_name || r.poi_id}</strong> · {LABEL[r.kind] || r.kind}</p>
                        {r.note && <p className="text-xs text-muted-foreground truncate">“{r.note}”</p>}
                      </div>
                      <span className="text-[11px] font-mono-data text-muted-foreground shrink-0">
                        until {new Date(r.expires_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <Button variant="ghost" size="sm" disabled={busy === r.id} onClick={() => end(r)} className="gap-1 text-muted-foreground">
                        {busy === r.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />} End
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminLive;
