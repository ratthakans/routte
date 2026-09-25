import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ExplorePOI } from '@/data/exploreData';
import type { LiveByPoi } from '@/hooks/useLiveSignals';
import { distanceMeters, formatDistance } from '@/lib/geo';
import { stopImage } from '@/lib/stopVisual';
import LiveChips from '@/components/LiveChips';
import { categoryLabel } from '@/lib/labels';
import { SampleChip } from '@/components/SampleNotice';
import { isSampleLocation } from '@/lib/cities';
import { useRouteStore } from '@/stores/useRouteStore';

interface Props {
  pois: ExplorePOI[];
  live: LiveByPoi;
  here: { lat: number; lng: number } | null;
  city: string;
  onOpen: (p: ExplorePOI) => void;
}

type Rail = { id: string; title: string; items: ExplorePOI[]; reason: (p: ExplorePOI) => string | null };

const MAX = 10;

/**
 * Explore is "what's around you", not a map clone: a handful of rails that
 * each answer one question a traveller actually has. A rail with nothing
 * honest to show is left out rather than padded.
 */
const AroundYou = ({ pois, live, here, city, onOpen }: Props) => {
  const sample = useRouteStore((s) => isSampleLocation(s.lastLocation));
  const { t } = useTranslation();
  const hour = new Date().getHours();

  const rails = useMemo<Rail[]>(() => {
    const withLive = pois.map((p) => (live.has(p.id) ? { ...p, live: live.get(p.id) } : p));
    const dist = (p: ExplorePOI) =>
      here && typeof p.lat === 'number' && typeof p.lng === 'number' ? distanceMeters(here, { lat: p.lat, lng: p.lng }) : null;
    const liveKinds = (p: ExplorePOI) => (p.live || []).map((l) => l.kind);
    const shown = new Set<string>();
    const excerpt = (s?: string) => (s ? (s.length > 90 ? `${s.slice(0, 88).trimEnd()}…` : s) : null);

    const liveNow = withLive.filter((p) => liveKinds(p).some((k) => k === 'special' || k === 'live_music'));
    const near = (a: ExplorePOI, b: ExplorePOI) => (dist(a) ?? Infinity) - (dist(b) ?? Infinity);
    const onlyHere = withLive.filter((p) => !!p.story).sort(near);
    // "Loved by locals" means a local put their name to it. A star rating is
    // not local knowledge; a story alone already has its own rail above.
    // Longest-standing hosts first — the people who have been here longest.
    const localFav = withLive.filter((p) => !!p.hostName)
      .sort((a, b) => (a.sinceYear ?? 9999) - (b.sinceYear ?? 9999));
    // "Right now" means someone at the venue said so. A catalog crowd_level is
    // a standing guess, not a report — it doesn't qualify.
    const quiet = withLive.filter((p) => liveKinds(p).includes('quiet'));
    const sunset = hour >= 14 && hour < 19
      ? withLive.filter((p) => (p.bestTime || []).some((b) => b === 'golden hour' || b === 'afternoon')
          || /viewpoint|sunset|nature|park/i.test(p.category || ''))
      : [];
    const detour = here
      ? withLive.filter((p) => (!!p.story || !!p.hostName) && (dist(p) ?? 0) > 3000).sort(near)
      : [];
    const stopping = withLive.filter((p) => (p.trendScore || 0) > 0).sort((a, b) => (b.trendScore || 0) - (a.trendScore || 0));

    return [
      { id: 'live', title: t('explore.rails.live'), items: liveNow, reason: (p) => (p.live || []).find((l) => l.note)?.note || null },
      { id: 'only', title: t('explore.rails.onlyIn', { city }), items: onlyHere, reason: (p) => excerpt(p.story) },
      { id: 'fav', title: t('explore.rails.localFavourite'), items: localFav, reason: (p) => (p.hostName ? t('explore.rails.withHost', { name: p.hostName }) : null) },
      { id: 'quiet', title: t('explore.rails.quiet'), items: quiet, reason: () => null },
      { id: 'sunset', title: t('explore.rails.sunset'), items: sunset, reason: () => null },
      { id: 'detour', title: t('explore.rails.detour'), items: detour, reason: (p) => { const d = dist(p); return d ? formatDistance(d) : null; } },
      { id: 'stopping', title: t('explore.rails.stopping'), items: stopping, reason: () => null },
    ]
      // A place appears in one rail only — once the catalogue is full, every
      // venue has a story and a host, and the rails otherwise showed the same
      // cards twice.
      .map((r) => { const items = r.items.filter((p) => !shown.has(p.id)).slice(0, MAX); items.forEach((p) => shown.add(p.id)); return { ...r, items }; })
      .filter((r) => r.items.length > 0);
  }, [pois, live, here, city, hour, t]);

  if (rails.length === 0) return null;

  return (
    <div className="pt-4 space-y-5">
      {rails.map((rail) => (
        <section key={rail.id}>
          <h2 className="px-5 text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-2 flex items-center gap-1.5">
            {rail.id === 'live' && <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />}
            {rail.title}
          </h2>
          <div className="flex gap-3 overflow-x-auto no-scrollbar px-5 pb-1 snap-x">
            {rail.items.map((p) => {
              const why = rail.reason(p);
              return (
                <button
                  key={`${rail.id}-${p.id}`}
                  onClick={() => onOpen(p)}
                  className="w-44 shrink-0 snap-start text-left rounded-2xl border border-border bg-card overflow-hidden hover:border-accent/40 transition-colors"
                >
                  <div className="h-24 relative">
                    <img src={stopImage(p)} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async" />
                    {sample && <SampleChip className="absolute top-2 left-2" />}
                  </div>
                  <div className="p-2.5 space-y-1">
                    <p className="text-[13px] font-display font-semibold text-foreground leading-tight line-clamp-1">{p.name}</p>
                    <LiveChips live={p.live} />
                    {why ? (
                      <p className="text-[11px] text-muted-foreground leading-snug line-clamp-3">{why}</p>
                    ) : (
                      <p className="text-[11px] text-muted-foreground line-clamp-1">{categoryLabel(p.category)}</p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

export default AroundYou;
