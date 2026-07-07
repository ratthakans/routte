import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, Eye, Heart, MapPin, Star, TrendingUp, TrendingDown, CheckCircle2, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface Stats {
  poi: { id: string; name: string; city: string; type: string; verified: boolean; claimed_by: string | null; photo_url: string | null };
  window_days: number;
  views: number; picks: number; wishlist: number; visits: number; arrivals: number;
  completion_rate: number | null;
  avg_rating: number | null;
  ratings_count: number;
  peer: { avg_picks: number; avg_visits: number; avg_rating: number | null; sample_size: number };
  error?: string;
}

const Delta = ({ value, peer, suffix = '' }: { value: number; peer: number; suffix?: string }) => {
  if (!peer) return <span className="text-muted-foreground text-[10px]">no peers</span>;
  const diff = value - peer;
  const pct = peer > 0 ? Math.round((diff / peer) * 100) : 0;
  const up = diff >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] font-mono-data ${up ? 'text-emerald-500' : 'text-destructive'}`}>
      <Icon className="w-3 h-3" />{up ? '+' : ''}{pct}% vs city avg {peer}{suffix}
    </span>
  );
};

const StatCard = ({ label, value, sub, icon: Icon, accent }: { label: string; value: string | number; sub?: React.ReactNode; icon: any; accent?: boolean }) => (
  <div className={`surface-1 border hairline rounded-xl p-4 ${accent ? 'border-accent/40' : ''}`}>
    <div className="flex items-center gap-2 mb-2">
      <Icon className={`w-3.5 h-3.5 ${accent ? 'text-accent' : 'text-muted-foreground'}`} />
      <span className="text-[10px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{label}</span>
    </div>
    <p className="font-display font-bold text-2xl text-foreground leading-none">{value}</p>
    {sub && <div className="mt-2">{sub}</div>}
  </div>
);

const AdminPoiStats = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data, error } = await supabase.rpc('get_poi_partner_stats', { _poi_id: id });
      if (error) { setErr(error.message); setLoading(false); return; }
      const s = data as unknown as Stats;
      if (s?.error) setErr(s.error); else setStats(s);
      setLoading(false);
    })();
  }, [id]);

  if (loading) return <div className="p-8 text-center text-muted-foreground">Loading…</div>;
  if (err || !stats) return (
    <div className="p-8 text-center">
      <p className="text-destructive mb-4">{err || 'No data'}</p>
      <button onClick={() => navigate('/admin')} className="text-accent text-sm">Back to Admin</button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-4xl mx-auto px-5 py-6">
        <button onClick={() => navigate('/admin')} className="inline-flex items-center gap-1 text-[11px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground hover:text-accent mb-4">
          <ChevronLeft className="w-3.5 h-3.5" /> Admin
        </button>

        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-4 mb-6">
          {stats.poi.photo_url && <img src={stats.poi.photo_url} className="w-20 h-20 rounded-xl object-cover border hairline" alt="" />}
          <div className="flex-1">
            <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Partner dashboard · last 30 days</p>
            <h1 className="font-display font-bold text-3xl text-foreground leading-tight">{stats.poi.name}</h1>
            <p className="text-sm text-muted-foreground mt-1">{stats.poi.city} · <span className="capitalize">{stats.poi.type}</span>
              {stats.poi.verified && <span className="ml-2 inline-flex items-center gap-1 text-accent text-[11px]"><CheckCircle2 className="w-3 h-3" /> Verified</span>}
              {stats.poi.claimed_by && <span className="ml-2 text-[11px] text-emerald-500">● Claimed</span>}
            </p>
          </div>
        </motion.div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <StatCard label="Views" value={stats.views} icon={Eye} />
          <StatCard label="Picks" value={stats.picks} icon={MapPin} accent
            sub={<Delta value={stats.picks} peer={stats.peer.avg_picks} />} />
          <StatCard label="Wishlist" value={stats.wishlist} icon={Heart} />
          <StatCard label="Visits" value={stats.visits} icon={Users}
            sub={<Delta value={stats.visits} peer={stats.peer.avg_visits} />} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <StatCard
            label="Completion rate"
            value={stats.completion_rate != null ? `${stats.completion_rate}%` : '—'}
            icon={CheckCircle2}
            sub={<span className="text-[10px] font-mono-data text-muted-foreground">{stats.arrivals}/{stats.picks} picks led to arrival</span>}
          />
          <StatCard
            label="Rating"
            value={stats.avg_rating != null ? `${stats.avg_rating}★` : '—'}
            icon={Star}
            accent
            sub={
              <span className="text-[10px] font-mono-data text-muted-foreground">
                {stats.ratings_count} ratings
                {stats.peer.avg_rating != null && <> · city avg {stats.peer.avg_rating}★</>}
              </span>
            }
          />
        </div>

        <div className="mt-8 surface-2 border hairline rounded-xl p-5">
          <h3 className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground mb-2">Benchmark</h3>
          <p className="text-sm text-foreground/80 leading-relaxed">
            Compared against <span className="font-bold text-foreground">{stats.peer.sample_size}</span> other POIs in {stats.poi.city?.split(',')[0] || 'this city'} over the same 30-day window.
          </p>
        </div>
      </div>
    </div>
  );
};

export default AdminPoiStats;
