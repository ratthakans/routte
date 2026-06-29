import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Users, ArrowRight, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useRouteStore } from '@/stores/useRouteStore';
import type { GeneratedRoute } from '@/data/mockData';

interface PublicRouteRow {
  id: string;
  name: string;
  city: string | null;
  payload: GeneratedRoute;
  saved_at: string;
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
}

const CommunityRail = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setCurrentRoute = useRouteStore((s) => s.setCurrentRoute);
  const [rows, setRows] = useState<PublicRouteRow[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data, error } = await supabase.rpc('get_recent_public_routes', { _limit: 10 });
      if (alive && !error && Array.isArray(data)) setRows(data as any);
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!rows || rows.length === 0) return null;

  const open = (row: PublicRouteRow) => {
    if (row.payload) {
      setCurrentRoute(row.payload);
      navigate('/route');
    }
  };

  return (
    <section className="px-5 pt-2 pb-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <Users className="w-3 h-3 text-accent" />
          <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">
            {t('home.communityRail', { defaultValue: "Today's ROUTTEs" })}
          </h2>
        </div>
        <ArrowRight className="w-3 h-3 text-muted-foreground" />
      </div>
      <div className="-mx-5 px-5 flex gap-2.5 overflow-x-auto pb-1 snap-x snap-mandatory scrollbar-hide">
        {rows.map((row, i) => {
          const initials = (row.display_name || 'R').slice(0, 1).toUpperCase();
          const stops = row.payload?.stops?.length || 0;
          return (
            <motion.button
              key={row.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              onClick={() => open(row)}
              className="snap-start shrink-0 w-[200px] text-left rounded-2xl border border-border surface-2 p-3 hover:border-accent/40 transition-colors"
            >
              <div className="flex items-center gap-2 mb-2">
                {row.avatar_url ? (
                  <img
                    src={row.avatar_url}
                    alt=""
                    className="w-6 h-6 rounded-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-gradient-accent text-accent-foreground text-[10px] font-bold flex items-center justify-center">
                    {initials}
                  </span>
                )}
                <span className="text-[11px] font-medium text-muted-foreground truncate">
                  {row.display_name || t('home.someone', { defaultValue: 'Someone' })}
                </span>
              </div>
              <h3 className="text-sm font-display font-bold text-foreground line-clamp-2 leading-tight mb-1.5">
                {row.name}
              </h3>
              <div className="flex items-center gap-1 text-[10px] font-mono-data text-muted-foreground">
                <MapPin className="w-3 h-3" />
                <span className="truncate">{(row.city || '').split(',')[0]}</span>
                <span className="opacity-50">·</span>
                <span>{stops} stops</span>
              </div>
            </motion.button>
          );
        })}
      </div>
    </section>
  );
};

export default CommunityRail;
