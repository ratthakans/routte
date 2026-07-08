import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Flame, ArrowRight, Star } from 'lucide-react';
import { useRouteStore } from '@/stores/useRouteStore';
import { usePOIs } from '@/hooks/usePOIs';
import { useGps } from '@/lib/geo';
import { getStopImage } from '@/lib/stopImages';
import { handleImgFallback } from '@/lib/imgFallback';

/**
 * Trending in <city> — top 6 POIs in the user's current city, ranked by a
 * rating × log(reviews) score. Tapping a tile opens Explore so the user
 * can pick it (and feeds it into the next ORIONS VÆST generation).
 */
const TrendingRail = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lastLocation, togglePick, pickedPOIs } = useRouteStore();
  const cityName = lastLocation.split(',')[0];
  const gps = useGps(true);
  const groups = usePOIs(cityName, gps.position);

  const pool = [...groups.places, ...groups.food, ...groups.activities];
  if (groups.loading || pool.length === 0) return null;

  const score = (p: any) => (Number(p.rating) || 0) * Math.log10(Math.max(10, Number(p.reviews) || 10));
  const top = [...pool].sort((a, b) => score(b) - score(a)).slice(0, 8);
  const pickedIds = new Set(pickedPOIs.map((p) => p.id));

  return (
    <section className="pt-2 pb-1">
      <div className="px-5 flex items-end justify-between mb-2.5">
        <div className="min-w-0">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent font-bold flex items-center gap-1.5">
            <Flame className="w-3 h-3" />
            {t('home.trendingIn', { city: cityName, defaultValue: `Trending in ${cityName}` })}
          </p>
          <p className="text-[11px] text-muted-foreground mt-0.5">{t('home.trendingSub', { defaultValue: 'Hot spots locals & travelers are loving' })}</p>
        </div>
        <button
          onClick={() => navigate('/explore')}
          className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground hover:text-foreground flex items-center gap-0.5 shrink-0"
        >
          {t('common.seeAll', { defaultValue: 'See all' })} <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      <div className="px-5 overflow-x-auto no-scrollbar">
        <div className="flex gap-2.5 pb-2 snap-x snap-mandatory">
          {top.map((p, i) => {
            const picked = pickedIds.has(p.id);
            return (
              <motion.button
                key={p.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i * 0.04, 0.3) }}
                onClick={() => { togglePick(p as any); }}
                className={`relative shrink-0 w-[140px] snap-start rounded-2xl overflow-hidden border bg-card text-left transition-colors ${picked ? 'border-accent' : 'border-border hover:border-accent/40'}`}
              >
                <div className="relative h-20">
                  <img
                    src={p.photoUrl || getStopImage((p as any).imageQuery, p.id, p.name)}
                    alt=""
                    className="w-full h-full object-cover"
                    onError={handleImgFallback((p as any).imageQuery, p.id, p.name)}
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-background/80 backdrop-blur-md text-[9px] font-bold text-accent flex items-center gap-0.5">
                    <Flame className="w-2.5 h-2.5" /> #{i + 1}
                  </span>
                </div>
                <div className="p-2">
                  <p className="text-[11px] font-display font-semibold text-foreground line-clamp-1">{p.name}</p>
                  <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                    <Star className="w-2.5 h-2.5 fill-accent text-accent" /> {Number(p.rating).toFixed(1)}
                    <span className="opacity-50">·</span>
                    <span className="truncate">{(p.reviews || 0).toLocaleString()}</span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default TrendingRail;
