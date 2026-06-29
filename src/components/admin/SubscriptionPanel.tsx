import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { TIER_CONFIG, computeExpiry, daysUntil, type Tier } from '@/lib/poiTiers';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Loader2, Sparkles } from 'lucide-react';

interface Sub {
  id: string;
  poi_id: string;
  tier: Tier;
  started_at: string;
  expires_at: string;
  auto_renew: boolean;
}

export const SubscriptionPanel = ({ poiId }: { poiId: string }) => {
  const [subs, setSubs] = useState<Sub[]>([]);
  const [tier, setTier] = useState<Tier>('standard');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const { data } = await supabase
      .from('poi_subscriptions')
      .select('*')
      .eq('poi_id', poiId)
      .order('expires_at', { ascending: false });
    setSubs((data as any) || []);
  };
  useEffect(() => { load(); }, [poiId]);

  const active = subs.find((s) => new Date(s.expires_at) > new Date());

  const activate = async () => {
    setLoading(true);
    const { data: sess } = await supabase.auth.getSession();
    const base = active ? new Date(active.expires_at) : new Date();
    const expires = computeExpiry(tier, base);
    const { error } = await supabase.from('poi_subscriptions').insert({
      poi_id: poiId,
      tier,
      started_at: (active ? base : new Date()).toISOString(),
      expires_at: expires.toISOString(),
      created_by: sess.session?.user.id,
    } as any);
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success(active ? 'Subscription extended' : 'Subscription activated');
    load();
  };

  const cancel = async (id: string) => {
    if (!confirm('Cancel this subscription (sets expiry to now)?')) return;
    const { error } = await supabase
      .from('poi_subscriptions')
      .update({ expires_at: new Date().toISOString() } as any)
      .eq('id', id);
    if (error) return toast.error(error.message);
    toast.success('Cancelled');
    load();
  };

  const days = active ? daysUntil(active.expires_at) : 0;

  return (
    <div className="rounded-lg border hairline p-3 surface-1 space-y-3">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-accent" />
        <span className="text-sm font-medium">Subscription</span>
        {active ? (
          <Badge className="ml-auto capitalize">{active.tier}</Badge>
        ) : (
          <Badge variant="secondary" className="ml-auto">Inactive</Badge>
        )}
      </div>

      {active && (
        <div className="text-xs space-y-0.5">
          <p className="text-muted-foreground">
            Expires {new Date(active.expires_at).toLocaleDateString()}
          </p>
          <p className={days < 7 ? 'text-destructive font-medium' : 'text-foreground'}>
            {days > 0 ? `${days} day${days === 1 ? '' : 's'} remaining` : 'Expired'}
          </p>
        </div>
      )}

      <div className="flex gap-2">
        <Select value={tier} onValueChange={(v) => setTier(v as Tier)}>
          <SelectTrigger className="h-9 flex-1"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(['standard', 'pro', 'premium'] as Tier[]).map((t) => (
              <SelectItem key={t} value={t}>
                {TIER_CONFIG[t].label} — {TIER_CONFIG[t].months}m · ฿{TIER_CONFIG[t].priceTHB}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={activate} disabled={loading} className="h-9">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : active ? 'Extend' : 'Activate'}
        </Button>
      </div>

      {subs.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
            History ({subs.length})
          </summary>
          <ul className="mt-2 space-y-1">
            {subs.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 py-1 border-t hairline">
                <span className="capitalize">{s.tier}</span>
                <span className="text-muted-foreground">
                  {new Date(s.started_at).toLocaleDateString()} → {new Date(s.expires_at).toLocaleDateString()}
                </span>
                {new Date(s.expires_at) > new Date() && (
                  <button onClick={() => cancel(s.id)} className="text-destructive hover:underline">
                    cancel
                  </button>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
};
