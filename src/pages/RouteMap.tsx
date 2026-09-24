import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useRef, useEffect } from 'react';
import { ChevronLeft, Clock, MapPin, Footprints, Share2, Sun } from 'lucide-react';
import { allRoutes } from '@/data/mockData';
import { useRouteStore } from '@/stores/useRouteStore';
import { createRouteShareLink } from '@/lib/shareRoute';
import { shareContent } from '@/lib/share';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { stopImage, stopTypeLabel } from '@/lib/stopVisual';
import TrustBadge from '@/components/TrustBadge';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { categoryLabel, daypartLabel, durationLabel } from '@/lib/labels';
import { cityDisplayName } from '@/lib/cities';

// A numbered pin in the app's accent. Built from markup so Leaflet needs no
// marker images.
const numberPin = (n: number) =>
  L.divIcon({
    className: '',
    html: `<div style="width:30px;height:30px;border-radius:50%;background:#f97316;color:#111;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;font:700 13px/1 ui-monospace,monospace">${n}</div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
  });

const RouteMap = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { currentRoute } = useRouteStore();
  useEffect(() => { if (!currentRoute) navigate('/home', { replace: true }); }, [currentRoute, navigate]);
  const route = currentRoute || allRoutes[0];
  const stops = route.stops;

  const scrollRef = useRef<HTMLDivElement>(null);
  const mapEl = useRef<HTMLDivElement>(null);
  const { i18n } = useTranslation();

  // The real map: every stop where it actually is, in order. The line joins
  // them in visiting order — it is the order, not a walking path. (This screen
  // used to draw pins at made-up positions over a terrain texture.)
  useEffect(() => {
    const pts = stops.filter((s) => typeof s.lat === 'number' && typeof s.lng === 'number');
    if (!mapEl.current || pts.length === 0) return;
    const map = L.map(mapEl.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false });
    map.attributionControl.setPrefix(false);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    const latlngs = pts.map((s) => [s.lat as number, s.lng as number] as [number, number]);
    L.polyline(latlngs, { color: '#f97316', weight: 3, opacity: 0.85, dashArray: '6 8' }).addTo(map);
    pts.forEach((s) => {
      const n = stops.indexOf(s) + 1;
      L.marker([s.lat as number, s.lng as number], { icon: numberPin(n), title: s.name }).addTo(map);
    });
    map.fitBounds(L.latLngBounds(latlngs), { padding: [36, 36], maxZoom: 16 });
    const fix = () => map.invalidateSize();
    requestAnimationFrame(fix);
    const tm = setTimeout(fix, 250);
    return () => { clearTimeout(tm); map.remove(); };
  }, [stops]);

  const totalDwell = stops.reduce((s, st) => s + (st.dwellMinutes ?? 0), 0);
  const totalLabel = durationLabel(totalDwell);

  const handleShare = async () => {
    // Mint a real public link (/r/:id) — the old `/origin/route` needed a login
    // and had no route for the recipient, and was unopenable inside the app.
    const url = (await createRouteShareLink(route)) || 'https://routte.to';
    // navigator.share direct is unreliable in the webview, and the old fallback
    // copied to the clipboard without saying so — on device the button read as
    // broken. shareContent is what the same action on /route already uses.
    const ok = await shareContent({ title: `Routte · ${route.name}`, text: `${route.name} — ${route.city}`, url });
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

        {/* Map */}
        <div className="relative w-full h-[46vh] md:h-[56vh] overflow-hidden">
          <div ref={mapEl} className="absolute inset-0 z-0" aria-label={t('routeMap.path')} />
        </div>
        <div className="px-5 pt-4 pb-5">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-accent font-bold mb-1">
            {cityDisplayName(route.city, i18n.language)}{route.daypart ? ` · ${daypartLabel(route.daypart)}` : ''}
          </p>
          <h1 className="font-display font-bold text-foreground text-2xl leading-tight line-clamp-2">{route.name}</h1>
        </div>

        {/* Stats strip */}
        <div className="px-5 relative z-20">
          <div className="grid grid-cols-4 gap-1.5 p-2 rounded-2xl surface-2 border border-border/60 shadow-lg shadow-background/40">
            <Stat icon={<MapPin className="w-3.5 h-3.5" />} value={`${stops.length}`} label={t('routeMap.stops')} />
            <Stat icon={<Footprints className="w-3.5 h-3.5" />} value={route.totalDistance.replace(/\s/g, '')} label={t('routeMap.distance')} />
            <Stat icon={<Clock className="w-3.5 h-3.5" />} value={totalLabel} label={t('routeMap.time')} />
            <Stat icon={<Sun className="w-3.5 h-3.5" />} value={route.daypart ? daypartLabel(route.daypart) : '—'} label={t('routeMap.daypart')} />
          </div>
        </div>

        {/* Timeline */}
        <div className="px-5 pt-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="h-px flex-1 bg-border/50" />
            <span className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground">{t('routeMap.path')}</span>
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
                            <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${tt.classes}`}>{t(tt.label)}</span>
                            <span className="text-[10px] font-mono-data text-muted-foreground">{stop.time}</span>
                          </div>
                          <h4 className="text-sm font-display font-semibold text-foreground truncate leading-snug">{stop.name}</h4>
                          <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                            <span className="truncate">{categoryLabel(stop.category)}</span>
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
