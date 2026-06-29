import { motion } from 'framer-motion';
import { Coffee, Utensils, Camera, Moon, Cloud, Sun, CloudRain, Wind, ArrowUpRight, Sparkles, Mountain } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useRouteStore, autoDaypart } from '@/stores/useRouteStore';
import { useSuggestVibes, type Vibe } from '@/hooks/useSuggestVibes';
import { useTasteProfile } from '@/hooks/useTasteProfile';
import pickMorning from '@/assets/pick-morning.webp';
import pickAfternoon from '@/assets/pick-afternoon.webp';
import pickEvening from '@/assets/pick-evening.webp';
import pickNight from '@/assets/pick-night.webp';
import imgCoffee from '@/assets/stop-coffee.webp';
import imgFood from '@/assets/stop-food.webp';
import imgBistro from '@/assets/stop-bistro.webp';
import imgMarket from '@/assets/stop-market.webp';
import imgViewpoint from '@/assets/stop-viewpoint.webp';
import imgTemple from '@/assets/stop-temple.webp';
import imgHeritage from '@/assets/stop-heritage.webp';
import imgCulture from '@/assets/stop-culture.webp';
import imgArt from '@/assets/stop-art.webp';
import imgTrekking from '@/assets/act-trekking.webp';
import imgKayak from '@/assets/act-kayak.webp';
import imgWellness from '@/assets/act-wellness.webp';

const ICONS = {
  coffee: Coffee, utensils: Utensils, camera: Camera, moon: Moon,
  sun: Sun, cloud: Cloud, sparkles: Sparkles, mountain: Mountain,
};

// Per-icon curated cover so cards never look identical
const IMG_BY_ICON: Record<string, string[]> = {
  coffee: [imgCoffee, imgBistro, pickMorning],
  utensils: [imgFood, imgBistro, imgMarket],
  camera: [imgViewpoint, imgArt, imgHeritage],
  moon: [pickNight, imgBistro, imgCulture],
  sun: [pickAfternoon, imgViewpoint, imgMarket],
  cloud: [pickAfternoon, imgCulture, imgHeritage],
  sparkles: [imgArt, imgWellness, imgHeritage],
  mountain: [imgTrekking, imgKayak, imgViewpoint],
};

const IMG_BY_DAYPART: Record<string, string> = {
  morning: pickMorning, afternoon: pickAfternoon, evening: pickEvening, night: pickNight,
};

// Stable hash so a given vibe always picks the same variant
const hashStr = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

const getWeather = () => {
  const h = new Date().getHours();
  const day = new Date().getDate();
  const seed = (h + day) % 4;
  const opts = [
    { icon: Sun, label: 'Sunny', temp: 32, tip: 'Hydrate' },
    { icon: Cloud, label: 'Cloudy', temp: 28, tip: 'Long walks' },
    { icon: CloudRain, label: 'Light rain', temp: 26, tip: 'Indoor picks' },
    { icon: Wind, label: 'Breezy', temp: 29, tip: 'Viewpoints' },
  ];
  return opts[seed];
};

const SmartSuggestions = () => {
  const navigate = useNavigate();
  const { setInterests, setMood, lastLocation, transport, interests, mood } = useRouteStore();
  const weather = getWeather();
  const WIcon = weather.icon;
  const currentDaypart = autoDaypart();
  const cityName = (lastLocation || '').split(',')[0] || 'Lampang';

  const { data: taste } = useTasteProfile();
  const { data, isLoading } = useSuggestVibes({
    city: cityName,
    daypart: currentDaypart,
    interests,
    mood,
    tasteProfile: taste || null,
  });
  const vibes: Vibe[] = data?.vibes || [];

  const handlePick = (s: Vibe) => {
    setInterests(s.interests);
    setMood(s.mood);
    // fire-and-forget bandit feedback
    import('@/integrations/supabase/client').then(({ supabase }) => {
      supabase.functions.invoke('suggest-vibes', {
        body: { action: 'tap', iconKey: s.iconKey, daypart: s.daypart, persona: (taste as any)?.persona || 'unknown' },
      }).catch(() => {});
    });
    navigate('/generating', {
      state: { location: lastLocation, transport, interests: s.interests, mood: s.mood, daypart: s.daypart },
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-mono-data uppercase tracking-[0.18em] text-muted-foreground">
          AI picks · for you{data?.fallback === false ? ' · live' : ''}
        </p>
        <div className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
          <WIcon className="w-3 h-3 text-accent" />
          <span className="font-bold text-foreground">{weather.temp}°</span>
          <span>· {weather.tip}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 md:gap-3">
        {(isLoading && vibes.length === 0 ? Array.from({ length: 4 }) : vibes).map((s: any, i: number) => {
          if (!s) {
            return (
              <div key={`sk-${i}`} className="aspect-[4/5] rounded-2xl border border-border bg-card animate-pulse" />
            );
          }
          const Icon = ICONS[s.iconKey as keyof typeof ICONS] || Sparkles;
          const isNow = s.daypart === currentDaypart;
          const pool = IMG_BY_ICON[s.iconKey as keyof typeof IMG_BY_ICON] || [IMG_BY_DAYPART[s.daypart] || pickMorning];
          const image = pool[hashStr(String(s.id || s.title || i)) % pool.length];
          return (
            <motion.button
              key={s.id || `v-${i}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04 }}
              onClick={() => handlePick(s)}
              className={`relative aspect-[4/5] rounded-2xl overflow-hidden border text-left transition-colors group ${
                isNow ? 'border-accent/60 shadow-elevated' : 'border-border hover:border-accent/40'
              }`}
            >
              <img
                src={image}
                alt={s.title}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent" />

              <div className="absolute top-2 left-2 right-2 flex items-start justify-between">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center backdrop-blur-md ${isNow ? 'bg-gradient-accent text-accent-foreground' : 'bg-background/60 border border-border/50 text-foreground'}`}>
                  <Icon className="w-3.5 h-3.5" />
                </div>
                {isNow ? (
                  <span className="px-1.5 py-0.5 rounded-full bg-accent text-accent-foreground text-[8px] font-bold uppercase tracking-wider">Now</span>
                ) : (
                  <span className="w-7 h-7 rounded-lg bg-background/60 backdrop-blur-md border border-border/50 flex items-center justify-center">
                    <ArrowUpRight className="w-3.5 h-3.5 text-foreground" />
                  </span>
                )}
              </div>

              <div className="absolute bottom-0 left-0 right-0 p-2.5">
                <p className="text-[13px] font-display font-bold text-foreground leading-tight">{s.title}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">{s.subtitle}</p>
                {s.narrative && (
                  <p className="text-[9px] text-foreground/80 italic mt-1 line-clamp-2 leading-tight">"{s.narrative}"</p>
                )}
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
};

export default SmartSuggestions;
