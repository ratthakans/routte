import { motion, useScroll, useTransform } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useRef, useEffect } from 'react';
import { ChevronLeft, Clock, MapPin, Star, Footprints, Share2, Sun } from 'lucide-react';
import { allRoutes } from '@/data/mockData';
import { useRouteStore } from '@/stores/useRouteStore';
import { createRouteShareLink } from '@/lib/shareRoute';
import { shareContent } from '@/lib/share';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { stopImage, stopTypeLabel } from '@/lib/stopVisual';
import TrustBadge from '@/components/TrustBadge';
import topoPattern from '@/assets/topo-pattern.webp';

const RouteMap = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { currentRoute } = useRouteStore();
  useEffect(() => { if (!currentRoute) navigate('/home', { replace: true }); }, [currentRoute, navigate]);
  const route = currentRoute || allRoutes[0];
  const stops = route.stops;

  const scrollRef = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll();
  const parallaxY = useTransform(scrollY, [0, 400], [0, 60]);
  const parallaxOpacity = useTransform(scrollY, [0, 300], [1, 0.5]);

  const pinPositions = stops.map((_, i) => {
    const total = stops.length;
    const topPercent = 14 + (i / (total - 1 || 1)) * 68;
    const leftPercent = 28 + Math.sin(i * 1.6) * 22;
    return { top: topPercent, left: leftPercent };
  });
  const pathD = pinPositions.length > 1
    ? `M ${pinPositions.map((p) => `${p.left} ${p.top}`).join(' L ')}`
    : '';

  const totalDwell = stops.reduce((s, st) => s + (st.dwellMinutes ?? 0), 0);
  const totalLabel = totalDwell > 0 ? `${Math.floor(totalDwell / 60)}h ${totalDwell % 60}m` : '—';

  const handleShare = async () => {
    // Mint a real public link (/r/:id) — the old `/origin/route` needed a login
    // and had no route for the recipient, and was unopenable inside the app.
    const url = (await createRouteShareLink(route)) || 'https://routte.to';
    // navigator.share direct is unreliable in the webview, and the old fallback
    // copied to the clipboard without saying so — on device the button read as
    // broken. shareContent is what the same action on /route already uses.
    const ok = await shareContent({ title: `ROUTTE · ${route.name}`, text: `${route.name} — ${route.city}`, url });
    if (ok) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('route.linkCopied'));
    } catch {
      toast.error(t('route.shareFailed'));
    }
  };

  return (
    <div ref={scrollRef} className="min-h-dvh bg-background pb-20">
      <div className="w-full max-w-3xl md:max-w-5xl mx-auto md:px-8">
        {/* Sticky header */}
        <header className="sticky top-0 z-30 bg-background/70 backdrop-blur-xl border-b border-border/40 safe-area-top">
          <div className="flex items-center justify-between px-5 py-3.5">
            <button onClick={() => navigate('/route')} className="w-9 h-9 -ml-2 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors" aria-label="Back">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-lg font-logo text-foreground">ROUTTE</span>
            <button onClick={handleShare} className="w-9 h-9 -mr-2 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors" aria-label="Share">
              <Share2 className="w-[18px] h-[18px]" />
            </button>
          </div>
        </header>

        {/* Hero map canvas */}
        <div className="relative w-full h-[52vh] md:h-[60vh] overflow-hidden">
          {/* Depth gradient */}
          <div className="absolute inset-0 bg-gradient-to-b from-[hsl(220_40%_8%)] via-[hsl(220_35%_10%)] to-background" />
          {/* Coral glow at bottom */}
          <div className="absolute inset-x-0 -bottom-32 h-64 bg-[radial-gradient(ellipse_at_center,hsl(var(--accent)/0.35)_0%,transparent_70%)] blur-2xl" />
          {/* Topo texture parallax */}
          <motion.img
            src={topoPattern}
            alt=""
            aria-hidden
            style={{ y: parallaxY, opacity: parallaxOpacity }}
            className="absolute inset-0 w-full h-[120%] object-cover opacity-[0.18] mix-blend-screen"
          />
          {/* Noise */}
          <div className="absolute inset-0 noise opacity-40" />

          {/* SVG path + pins */}
          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <linearGradient id="route-line" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="hsl(var(--accent))" stopOpacity="0.9" />
                <stop offset="100%" stopColor="hsl(var(--accent))" stopOpacity="0.45" />
              </linearGradient>
              <filter id="route-glow">
                <feGaussianBlur stdDeviation="0.6" result="b" />
                <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>
            {pathD && (
              <motion.path
                d={pathD}
                fill="none"
                stroke="url(#route-line)"
                strokeWidth="0.6"
                strokeDasharray="1.6 1.2"
                strokeLinecap="round"
                filter="url(#route-glow)"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.8, ease: 'easeInOut' }}
              />
            )}
          </svg>

          {/* Pins */}
          {stops.map((stop, i) => {
            const pos = pinPositions[i];
            const isLast = i === stops.length - 1;
            return (
              <motion.div
                key={stop.id}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.4 + i * 0.12, type: 'spring', stiffness: 280, damping: 18 }}
                className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
                style={{ top: `${pos.top}%`, left: `${pos.left}%` }}
              >
                <div className="relative">
                  {isLast && (
                    <span className="absolute inset-0 -m-1 rounded-full bg-accent/40 animate-ping" aria-hidden />
                  )}
                  <div className="relative w-10 h-10 rounded-full bg-gradient-accent text-accent-foreground font-mono-data font-bold text-[12px] flex items-center justify-center shadow-lg shadow-accent/40 ring-2 ring-background">
                    <span className="absolute inset-0.5 rounded-full bg-[radial-gradient(circle_at_30%_25%,hsl(0_0%_100%/0.35),transparent_55%)]" aria-hidden />
                    <span className="relative">{i + 1}</span>
                  </div>
                </div>
              </motion.div>
            );
          })}

          {/* Title overlay */}
          <div className="absolute bottom-5 left-5 right-5 z-20">
            <p className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent font-bold mb-1">
              {route.city}{route.daypart ? ` · ${route.daypart}` : ''}
            </p>
            <h1 className="font-display font-bold text-foreground text-2xl leading-tight line-clamp-2">{route.name}</h1>
          </div>
        </div>

        {/* Stats strip */}
        <div className="px-5 -mt-3 relative z-20">
          <div className="grid grid-cols-4 gap-1.5 p-2 rounded-2xl surface-2 border border-border/60 shadow-lg shadow-background/40">
            <Stat icon={<MapPin className="w-3.5 h-3.5" />} value={`${stops.length}`} label="Stops" />
            <Stat icon={<Footprints className="w-3.5 h-3.5" />} value={route.totalDistance.replace(/\s/g, '')} label="Distance" />
            <Stat icon={<Clock className="w-3.5 h-3.5" />} value={totalLabel} label="Time" />
            <Stat icon={<Sun className="w-3.5 h-3.5" />} value={route.daypart || '—'} label="Daypart" />
          </div>
        </div>

        {/* Timeline */}
        <div className="px-5 pt-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="h-px flex-1 bg-border/50" />
            <span className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">The Path</span>
            <div className="h-px flex-1 bg-border/50" />
          </div>

          <div className="relative">
            {/* vertical rail */}
            <div className="absolute left-[15px] top-2 bottom-2 w-px bg-gradient-to-b from-accent/60 via-accent/20 to-transparent" />

            <ol className="space-y-3">
              {stops.map((stop, i) => {
                const tt = stopTypeLabel(stop);
                return (
                  <li key={stop.id}>
                    <motion.div
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.6 + i * 0.06 }}
                      className="relative flex items-stretch gap-3"
                    >
                      {/* Node */}
                      <div className="relative w-8 shrink-0 flex justify-center pt-3">
                        <span className="relative w-3 h-3 rounded-full bg-accent ring-4 ring-background shadow shadow-accent/40">
                          <span className="absolute inset-0 rounded-full bg-accent/40 animate-ping" aria-hidden />
                        </span>
                      </div>

                      {/* Card */}
                      <div className="flex-1 rounded-2xl border border-border/60 surface-2 overflow-hidden flex">
                        <div className="w-20 h-20 shrink-0 relative">
                          <img src={stopImage(stop)} alt={stop.name} className="w-full h-full object-cover" loading="lazy" decoding="async" />
                          {stop.trustLevel && (
                            <span className="absolute bottom-1 right-1">
                              <TrustBadge level={stop.trustLevel} />
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0 p-2.5 pr-3">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${tt.classes}`}>{tt.label}</span>
                            <span className="text-[10px] font-mono-data text-muted-foreground">{stop.time}</span>
                          </div>
                          <h4 className="text-sm font-display font-semibold text-foreground truncate leading-snug">{stop.name}</h4>
                          <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                            <span className="flex items-center gap-0.5"><Star className="w-2.5 h-2.5 fill-accent text-accent" />{stop.rating}</span>
                            <span className="opacity-50">·</span>
                            <span className="truncate">{stop.category}</span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                    {/* Leg distance between cards */}
                    {i < stops.length - 1 && stops[i + 1]?.distance && stops[i + 1].distance !== 'Start' && (
                      <div className="ml-12 my-1 flex items-center gap-1.5 text-[10px] font-mono-data text-muted-foreground/80">
                        <span className="opacity-60">↓</span>
                        <span>{stops[i + 1].distance}</span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};

const Stat = ({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) => (
  <div className="p-2.5 rounded-xl bg-background/60 text-center">
    <div className="flex items-center justify-center text-accent mb-1">{icon}</div>
    {/* Long values (e.g. the "afternoon" daypart) step down a size rather than
        being hard-truncated — slicing turned "night" into "nigh" on screen. */}
    <div className={`${value.length > 7 ? 'text-[11px]' : 'text-[13px]'} font-display font-bold text-foreground leading-none`}>{value}</div>
    <div className="text-[9px] font-mono-data font-medium uppercase tracking-[0.16em] text-muted-foreground mt-1">{label}</div>
  </div>
);

export default RouteMap;
