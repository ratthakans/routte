import { motion, AnimatePresence } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { cityDisplayName, isSampleLocation, realLocation } from '@/lib/cities';
import { categorySearchText, categoryLabel } from '@/lib/labels';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  MapPin, ChevronRight, X, Search, Sparkles, Landmark, Utensils, Mountain, Plus, Check, Heart, SlidersHorizontal, WifiOff,
} from 'lucide-react';
import { useRouteStore } from '@/stores/useRouteStore';
import TrustBadge from '@/components/TrustBadge';
import { SampleBanner, SampleChip } from '@/components/SampleNotice';


import { type ExploreCategory, type ExplorePOI } from '@/data/exploreData';
import { usePOIs } from '@/hooks/usePOIs';
import { useLiveSignals } from '@/hooks/useLiveSignals';
import AroundYou from '@/components/AroundYou';
import PerksRail from '@/components/PerksRail';
import CityPicker from '@/components/CityPicker';
import { getStopImage } from '@/lib/stopImages';
import { handleImgFallback } from '@/lib/imgFallback';
import { formatTransportDistance, formatTransportFromMeters } from '@/lib/distanceFormat';
import { useGps, distanceMeters as haversineMeters } from '@/lib/geo';
import { haptic } from '@/lib/haptic';
import { useDebounce } from '@/hooks/useDebounce';
import { useIdlePrefetch } from '@/hooks/useIdlePrefetch';
import { ALL_INTERESTS } from '@/components/InterestsSheet';
import { poiMatchesInterests, poiMatchesPrice, poiIsOpenNow } from '@/lib/interestMatch';
import { toast } from 'sonner';
import { openPlace } from '@/lib/openMaps';
import { hasLocalKnowledge, placeFacts } from '@/lib/experience';
import { useInterimWriteups, writeupLang } from '@/lib/interimWriteups';
import FactsCard from '@/components/FactsCard';
import SampleStory from '@/components/SampleStory';


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const tabDefs: { id: ExploreCategory; icon: any }[] = [
  { id: 'places', icon: Landmark },
  { id: 'food', icon: Utensils },
  { id: 'activities', icon: Mountain },
];

const Explore = () => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  const { lastLocation, setLastLocation, pickedPOIs, togglePick, clearPicks, wishlist, toggleWishlist, transport, interests: userInterests } = useRouteStore();
  const wishedIds = new Set(wishlist.map((p) => p.id));
  const [tab, setTab] = useState<ExploreCategory>('places');
  const [query, setQuery] = useState('');
  // The full grid is a drawer, not the page: Explore opens on search and the
  // rails that answer "what's worth it around me now". A query opens it too.
  const [showAll, setShowAll] = useState(false);
  const gridOpen = !!query || showAll;
  const pickedIds = new Set(pickedPOIs.map((p) => p.id));
  const [showLocation, setShowLocation] = useState(false);
  const [selected, setSelected] = useState<ExplorePOI | null>(null);
  const [visibleCount, setVisibleCount] = useState(12);

  // ----- Filters (persisted) -----
  const FILTERS_KEY = 'routte-explore-filters';
  // No "by rating": Routte doesn't pick by stars, so Explore doesn't teach it.
  type SortKey = 'trending' | 'nearest';
  const [interestFilter, setInterestFilter] = useState<string[]>([]);
  const [priceFilter, setPriceFilter] = useState<string[]>([]);
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('trending');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(FILTERS_KEY);
      if (raw) {
        const v = JSON.parse(raw);
        if (Array.isArray(v.interestFilter)) setInterestFilter(v.interestFilter);
        if (Array.isArray(v.priceFilter)) setPriceFilter(v.priceFilter);
        if (typeof v.openNowOnly === 'boolean') setOpenNowOnly(v.openNowOnly);
        if (['trending', 'nearest'].includes(v.sortBy)) setSortBy(v.sortBy);
      }
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(FILTERS_KEY, JSON.stringify({ interestFilter, priceFilter, openNowOnly, sortBy }));
    } catch {}
  }, [interestFilter, priceFilter, openNowOnly, sortBy]);

  const activeFilterCount =
    (interestFilter.length > 0 ? 1 : 0) +
    (priceFilter.length > 0 ? 1 : 0) +
    (openNowOnly ? 1 : 0) +
    (sortBy !== 'trending' ? 1 : 0);

  const clearAllFilters = () => {
    setInterestFilter([]); setPriceFilter([]); setOpenNowOnly(false); setSortBy('trending');
  };

  // Warm up next likely screen (Generating is lazy; Route/RouteMap are static).
  useIdlePrefetch([() => import('@/pages/Generating')]);

  const cityName = lastLocation.split(',')[0];
  const cityLabel = cityDisplayName(lastLocation, i18n.language);
  // The labelled sample catalogue (see useSampleCatalogue).
  const sample = isSampleLocation(lastLocation);
  // How far the city's curation has got — shown while the catalogue is thin,
  // because Explore is Routte's own places only and says so.
  const [readyCount, setReadyCount] = useState<number | null>(null);
  useEffect(() => {
    let off = false;
    (supabase.rpc as any)('network_stats', { p_city: cityName })
      .then(({ data }: { data: { ready?: number } | null }) => { if (!off && typeof data?.ready === 'number') setReadyCount(data.ready); }, () => {});
    return () => { off = true; };
  }, [cityName]);
  const gps = useGps(true);
  const groups = usePOIs(cityName, gps.position);
  const live = useLiveSignals(cityName);
  const allPois = useMemo(() => [...groups.places, ...groups.food, ...groups.activities], [groups.places, groups.food, groups.activities]);
  const items = groups[tab];
  // Real places without a local's story yet show a facts card; an interim
  // writeup contributes its highlights as extra fact chips (never its
  // description). Never for the sample catalogue.
  const interimIds = useMemo(
    () => (sample ? [] : allPois.filter((p) => UUID_RE.test(p.id) && !hasLocalKnowledge(p)).map((p) => p.id)),
    [sample, allPois],
  );
  const interimFor = useInterimWriteups(interimIds, writeupLang(i18n.language));
  // While the catalogue is small, tabs and filters only get in the way.
  const compact = allPois.length < 24;
  const debouncedQuery = useDebounce(query, 200);

  const distMeters = (p: ExplorePOI): number | null => {
    if (gps.position && typeof p.lat === 'number' && typeof p.lng === 'number') {
      return haversineMeters(gps.position, { lat: p.lat, lng: p.lng });
    }
    if (typeof (p as any).distanceMeters === 'number') return (p as any).distanceMeters;
    return null;
  };

  // Filter + sort + featured are recomputed only when inputs change (was running
  // the whole chain — incl. haversine in the sort comparator — on every render).
  const { sorted, featured, gridPool } = useMemo(() => {
    const q = debouncedQuery.toLowerCase();
    // Search the whole card, not just the name — "coffee", "vegan", "temple"
    // now match category / highlights / description, not only venue names.
    // A query searches every tab (a search that only looked at "Places"
    // found no coffee even with a café on file), and matches the category in
    // Thai and its everyday synonyms too. A small catalogue is one list.
    const base = q || compact ? allPois : items;
    const searchFiltered = q
      ? base.filter((i) => [
          i.name, categorySearchText(i.category), i.mood, i.description, (i.highlights || []).join(' '), i.exploreCategory,
        ].filter(Boolean).join(' ').toLowerCase().includes(q))
      : base;
    const filtered = searchFiltered
      .filter((p) => poiMatchesInterests(p, interestFilter))
      .filter((p) => poiMatchesPrice(p, priceFilter))
      .filter((p) => (openNowOnly ? poiIsOpenNow(p) !== false : true)); // keep unknown-hours

    const dist = (p: ExplorePOI) =>
      (gps.position && typeof p.lat === 'number' && typeof p.lng === 'number')
        ? haversineMeters(gps.position, { lat: p.lat, lng: p.lng }) : Number.POSITIVE_INFINITY;
    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === 'nearest') return dist(a) - dist(b);
      // Default order: places that carry local knowledge first, then what people
      // on Routte are actually visiting. It used to be stars × review count —
      // popularity, the thing Routte says it routes around.
      const score = (p: ExplorePOI) => (p.story ? 1000 : 0) + (p.hostName ? 500 : 0) + (p.trustLevel === 'verified' ? 100 : 0) + Math.min(p.trendScore || 0, 99);
      return score(b) - score(a);
    });

    // There is no paid placement, so there is no "featured" rail: it showed
    // admin-verified places under a false "Sponsored" label.
    const featured: ExplorePOI[] = [];
    const featuredIds = new Set(featured.map((p) => p.id));
    const gridPool = featuredIds.size ? sorted.filter((p) => !featuredIds.has(p.id)) : sorted;
    return { sorted, featured, gridPool };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, allPois, compact, debouncedQuery, interestFilter, priceFilter, openNowOnly, sortBy, gps.position]);

  const visible = gridPool.slice(0, visibleCount);
  const hasMore = gridPool.length > visibleCount;

  // Reset pagination when tab / search / filters change
  useEffect(() => { setVisibleCount(12); }, [tab, debouncedQuery, interestFilter, priceFilter, openNowOnly, sortBy]);

  // Infinite scroll — a sentinel below the grid grows the page automatically,
  // no "Load more" tap needed. IntersectionObserver + a passive scroll/resize
  // fallback (IO is throttled in hidden/webview edge cases), re-armed on every
  // growth so a sentinel that stays on-screen keeps loading until done.
  const loadMoreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el || !hasMore) return;
    let done = false;
    const grow = () => {
      if (done) return;
      done = true;
      setVisibleCount((c) => c + 12);
    };
    const nearViewport = () => el.getBoundingClientRect().top < window.innerHeight + 600;
    const onScroll = () => { if (nearViewport()) grow(); };
    const io = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) grow(); },
      { rootMargin: '600px 0px' },
    );
    io.observe(el);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    onScroll(); // sentinel may already be in view (short first page)
    return () => {
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [hasMore, visibleCount]);

  // Recent search chips — persisted across sessions, max 6
  const RECENTS_KEY = 'routte-explore-recents';
  const [recents, setRecents] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]'); } catch { return []; }
  });
  const lastSavedRef = useRef<string>('');
  useEffect(() => {
    const q = debouncedQuery.trim();
    if (q.length < 2 || q === lastSavedRef.current) return;
    lastSavedRef.current = q;
    setRecents((prev) => {
      const next = [q, ...prev.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 6);
      try { localStorage.setItem(RECENTS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }, [debouncedQuery]);

  const clearRecents = () => {
    setRecents([]);
    try { localStorage.removeItem(RECENTS_KEY); } catch {}
  };

  const distanceLabel = (p: ExplorePOI): string => {
    if (gps.position && typeof p.lat === 'number' && typeof p.lng === 'number') {
      return formatTransportFromMeters(haversineMeters(gps.position, { lat: p.lat, lng: p.lng }), transport);
    }
    if (typeof p.distanceMeters === 'number' && p.distanceMeters > 0) {
      return formatTransportFromMeters(p.distanceMeters, transport);
    }
    return formatTransportDistance(p.distance, transport);
  };

  const handleTogglePick = (p: ExplorePOI) => {
    const wasPicked = pickedIds.has(p.id);
    togglePick(p);
    haptic('light');
    if (wasPicked) {
      toast(t('explore.removedToast', { name: p.name }), {
        action: { label: t('common.undo'), onClick: () => togglePick(p) },
        duration: 4000,
      });
    } else {
      toast.success(t('explore.pickedToast', { name: p.name }), {
        action: { label: t('common.undo'), onClick: () => togglePick(p) },
        duration: 4000,
      });
    }
  };

  const handleToggleWishlist = (p: ExplorePOI) => {
    const wasWished = wishedIds.has(p.id);
    toggleWishlist(p);
    haptic('light');
    toast(wasWished ? t('explore.removedWishlist') : t('explore.addedWishlist'), {
      action: { label: t('common.undo'), onClick: () => toggleWishlist(p) },
      duration: 4000,
    });
  };


  const handleSelectLocation = (loc: string) => {
    setLastLocation(loc);
    setShowLocation(false);
  };


  return (
    <div className="min-h-screen flex flex-col bg-background pb-24 md:pb-24">
      <div className="w-full max-w-4xl md:max-w-6xl lg:max-w-7xl mx-auto md:px-8 flex flex-col flex-1">
      {/* Header — Home-aligned */}
      <header className="flex items-center justify-between px-5 pt-4 shrink-0">
        <div>
          <span className="text-lg font-logo text-foreground">ROUTTE</span>
          <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <span className="text-accent font-medium">{t('explore.aroundYouTitle')}</span>
          </p>
        </div>

      </header>

      {/* Location + spots chips row (replaces hero image) */}
      <div className="px-5 pt-3 flex items-center justify-between gap-2 shrink-0">
        <button
          onClick={() => setShowLocation(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full surface-2 border border-border text-foreground text-[11px] font-semibold"
        >
          <MapPin className="w-3 h-3 text-accent" />
          <span className="truncate max-w-[180px]">{t('explore.around', { city: cityLabel })}</span>
          <ChevronRight className="w-3 h-3 opacity-60" />
        </button>
        <span className="inline-flex items-center px-2.5 py-1 rounded-full surface-2 border border-border text-foreground text-[11px] font-mono-data">
          {groups.loading ? '…' : t('explore.items', { n: allPois.length })}
        </span>

      </div>


      {/* Search first */}
      <div className="shrink-0 px-5 pt-3 space-y-2.5">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('explore.search', { city: cityLabel })}
            className="w-full h-10 pl-10 pr-9 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-ring/30"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Recent search chips */}
        {!query && recents.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">
            <span className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground shrink-0">Recent</span>
            {recents.map((r) => (
              <button
                key={r}
                onClick={() => { setQuery(r); haptic('light'); }}
                className="shrink-0 px-2.5 h-7 rounded-full border border-border surface-2 text-[11px] font-semibold text-foreground hover:border-accent/40 transition-colors"
              >
                {r}
              </button>
            ))}
            <button
              onClick={clearRecents}
              className="shrink-0 px-2 h-7 rounded-full text-[10px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
              aria-label="Clear recent searches"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* What's around you — rails that each answer one question. Hidden
          while searching: a query means the traveller already knows what
          they want, and the grid answers it. */}
      {!query && (
        <>
          {sample && <SampleBanner variant="explore" className="mx-5 mt-4" />}
          {!sample && !groups.loading && allPois.length < 12 && (
            <div className="mx-5 mt-4 rounded-3xl border border-accent/30 bg-gradient-to-br from-accent/10 to-transparent p-5">
              <p className="font-display font-bold text-lg text-foreground">{t('explore.emptyTitle', { city: cityLabel })}</p>
              <p className="mt-1.5 text-[13px] text-muted-foreground leading-relaxed">{t('explore.emptyBody', { ready: readyCount ?? allPois.length })}</p>
              <button onClick={() => navigate('/home')} className="mt-4 inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-gradient-accent text-accent-foreground text-xs font-bold">
                {t('explore.emptyCta')}
              </button>
            </div>
          )}
          <AroundYou pois={allPois} live={live} here={gps.position} city={cityLabel} onOpen={(p) => setSelected(p)} />
          <PerksRail city={realLocation(lastLocation)} />
          {allPois.length > 0 && (
            <div className="px-5 pt-6">
              <button
                onClick={() => { setShowAll((v) => !v); haptic('light'); }}
                aria-expanded={showAll}
                className="w-full h-11 rounded-2xl border border-border surface-2 text-xs font-bold text-foreground hover:border-accent/40 transition-colors inline-flex items-center justify-center gap-1.5"
              >
                {showAll ? t('explore.hideAll') : t('explore.browseAllN', { n: allPois.length })}
                <ChevronRight className={`w-3.5 h-3.5 transition-transform ${showAll ? '-rotate-90' : 'rotate-90'}`} />
              </button>
            </div>
            )}
        </>
      )}

      {gridOpen && (<>
      {!compact && <div className="shrink-0 px-5 pt-3 space-y-2.5">
        {/* 3 tabs (the 3 actions for this page) */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl surface-2">
          {tabDefs.map((tb) => {
            const Icon = tb.icon;
            const sel = tab === tb.id;
            return (
              <button
                key={tb.id}
                onClick={() => setTab(tb.id)}
                className={`relative h-10 rounded-xl flex items-center justify-center gap-1.5 text-[11px] font-bold transition-colors ${
                  sel ? 'text-accent-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {sel && (
                  <motion.span
                    layoutId="explore-tab"
                    className="absolute inset-0 rounded-xl bg-gradient-accent"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  />
                )}
                <Icon className="relative w-3.5 h-3.5" />
                <span className="relative">{t(`explore.tabs.${tb.id}`)}</span>
              </button>
            );
          })}

        </div>

        {/* Filter chips row */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1">
          <button
            onClick={() => setShowFilters(true)}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 h-8 rounded-full border text-[11px] font-bold transition-colors ${
              activeFilterCount > 0 ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-foreground hover:border-accent/40'
            }`}
            aria-label={t('explore.filters.title')}
          >
            <SlidersHorizontal className="w-3 h-3" />
            {t('explore.filters.title')}
            {activeFilterCount > 0 && (
              <span className="ml-0.5 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-accent text-accent-foreground text-[9px] font-mono-data">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Quick: use my interests */}
          {userInterests.length > 0 && (
            <button
              onClick={() => setInterestFilter(interestFilter.length > 0 ? [] : userInterests)}
              className={`shrink-0 inline-flex items-center gap-1 px-3 h-8 rounded-full border text-[11px] font-bold transition-colors ${
                interestFilter.length > 0 ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-foreground hover:border-accent/40'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              {interestFilter.length > 0 ? t('explore.filters.active', { n: interestFilter.length }) : t('explore.filters.useMyInterests')}
            </button>
          )}

          {/* Quick: sort */}
          {(['nearest'] as const).map((s) => {
            const sel = sortBy === s;
            return (
              <button
                key={s}
                onClick={() => setSortBy(sel ? 'trending' : s)}
                className={`shrink-0 inline-flex items-center px-3 h-8 rounded-full border text-[11px] font-bold transition-colors ${
                  sel ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-foreground hover:border-accent/40'
                }`}
              >
                {t('explore.filters.sortNearest')}
              </button>
            );
          })}

          {activeFilterCount > 0 && (
            <button
              onClick={clearAllFilters}
              className="shrink-0 px-3 h-8 rounded-full text-[10px] font-bold uppercase tracking-wider text-muted-foreground hover:text-foreground"
            >
              {t('explore.filters.clearAll')}
            </button>
          )}
        </div>
      </div>}

      {/* Scrollable grid */}
      <div className="flex-1 px-5 pt-3 pb-3">
        {groups.loading && sorted.length === 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl overflow-hidden border border-border bg-card">
                <div className="h-28 skeleton" />
                <div className="p-2.5 space-y-2">
                  <div className="h-3 rounded skeleton w-3/4" />
                  <div className="h-2 rounded skeleton w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : groups.failed ? (
          /* A failed lookup must never read as "there is nothing in Bangkok". */
          <div className="text-center py-12">
            <div className="w-14 h-14 rounded-2xl bg-destructive/10 mx-auto mb-3 flex items-center justify-center">
              <WifiOff className="w-6 h-6 text-destructive" />
            </div>
            <p className="text-sm text-muted-foreground max-w-xs mx-auto">{t('explore.loadFailed')}</p>
            <button onClick={() => groups.refetch?.()} className="mt-4 px-4 py-2 rounded-full border border-border text-xs font-bold text-foreground">
              {t('common.retry')}
            </button>
          </div>
        ) : sorted.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-14 h-14 rounded-2xl bg-secondary mx-auto mb-3 flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">{t('explore.noMatches', { city: cityLabel })}</p>
            <button onClick={() => navigate('/generating', { state: { location: lastLocation } })} className="mt-4 px-4 py-2 rounded-full bg-gradient-accent text-accent-foreground text-xs font-bold glow-accent">
              {t('explore.letAiPlan')}
            </button>

          </div>
        ) : (
          <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {visible.map((p, i) => {
              const picked = pickedIds.has(p.id);
              return (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.03, 0.3) }}
                  onClick={() => setSelected(p)}
                  role="button"
                  tabIndex={0}
                  aria-label={t('explore.viewName', { name: p.name })}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(p); } }}

                  className={`relative rounded-2xl overflow-hidden border bg-card transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${picked ? 'border-accent' : p.trustLevel === 'verified' ? 'border-amber-400/70 ring-1 ring-amber-400/40' : p.trustLevel === 'registered' ? 'border-accent/40' : 'border-border hover:border-accent/40'}`}
                >
                  <div className="relative h-28">
                    <img src={p.photoUrl || getStopImage(p.imageQuery, p.id, p.name)} alt={p.name} className="w-full h-full object-cover" onError={handleImgFallback((p as any).imageQuery, p.id, p.name)}  loading="lazy" decoding="async" />
                    {sample ? <SampleChip className="absolute top-2 left-2" /> : p.trustLevel && <TrustBadge level={p.trustLevel} className="absolute top-2 left-2" />}
                    <button
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleToggleWishlist(p); }}
                      className={`absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center transition-all ${wishedIds.has(p.id) ? 'bg-accent text-accent-foreground' : 'bg-background/70 backdrop-blur-md border border-border/50 text-foreground'}`}
                      aria-label={wishedIds.has(p.id) ? t('explore.removeFromWishlist', { name: p.name }) : t('explore.addToWishlist', { name: p.name })}
                    >
                      <Heart className={`w-3.5 h-3.5 ${wishedIds.has(p.id) ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                  <div className="p-2.5 pr-9">
                    <p className="text-sm font-display font-semibold text-foreground line-clamp-1">{p.name}</p>
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                      <span className="truncate">{categoryLabel(p.category)}</span>
                      <span>·</span>
                      <span className="truncate">{distanceLabel(p)}</span>
                    </div>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleTogglePick(p); }}
                    className={`absolute bottom-2 right-2 w-7 h-7 rounded-full flex items-center justify-center transition-all ${picked ? 'bg-gradient-accent text-accent-foreground' : 'bg-background/80 border border-border text-foreground'}`}
                    aria-label={picked ? t('explore.removePick') : t('explore.addPick')}
                  >
                    {picked ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  </button>
                </motion.div>
              );
            })}
          </div>
          {hasMore && (
            <div ref={loadMoreRef} className="flex justify-center pt-5 pb-2" aria-hidden>
              <span className="inline-flex items-center gap-2 text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground/70">
                <span className="w-3.5 h-3.5 border-2 border-muted-foreground/40 border-t-accent rounded-full animate-spin" />
                {visible.length} / {gridPool.length}
              </span>
            </div>
          )}
          </>
        )}
      </div>
      </>)}

      {/* ODbL: place outlines (name, position, hours) start from OSM; the
          stories on top of them are Routte's own. */}
      <p className="px-5 pt-4 pb-2 text-[10px] text-muted-foreground/70">
        <button onClick={() => navigate('/how-routte-chooses')} className="underline mr-2">{t('howChooses.link')}</button>
        {t('common.osm')} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors</a>
      </p>

      {/* Sticky picks bar */}
      <AnimatePresence>
        {pickedPOIs.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }}
            className="sticky bottom-20 z-20 mx-4 mb-2 rounded-2xl glass-strong p-2.5 flex items-center gap-3 shadow-elevated"
          >
            <div className="flex -space-x-2 flex-shrink-0">
              {pickedPOIs.slice(0, 3).map((p) => (
                <div key={p.id} className="w-8 h-8 rounded-full overflow-hidden border-2 border-card">
                  <img src={p.photoUrl || getStopImage(p.imageQuery, p.id, p.name)} alt="" className="w-full h-full object-cover" onError={handleImgFallback((p as any).imageQuery, p.id, p.name)}  loading="lazy" decoding="async" />
                </div>
              ))}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-foreground">{t('explore.picked', { n: pickedPOIs.length })}</p>
              <button onClick={clearPicks} className="text-[10px] text-muted-foreground hover:text-foreground">{t('common.clearAll')}</button>
            </div>
            <button
              onClick={() => navigate('/generating', { state: { location: lastLocation, picks: pickedPOIs } })}
              className="h-10 px-4 rounded-xl bg-gradient-accent text-accent-foreground text-xs font-bold glow-accent flex items-center gap-1.5"
            >
              {t('explore.buildRoutte')} <ChevronRight className="w-3.5 h-3.5" />
            </button>

          </motion.div>
        )}
      </AnimatePresence>


      {/* Detail sheet */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center"
            onClick={() => setSelected(null)}
          >
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'tween', duration: 0.25 }}
              className="w-full max-w-lg md:max-w-2xl bg-card rounded-t-3xl md:rounded-3xl md:my-8 overflow-hidden max-h-[88vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="relative h-48">
                <img src={selected.photoUrl || getStopImage(selected.imageQuery, selected.id, selected.name)} alt={selected.name} className="w-full h-full object-cover" onError={handleImgFallback(selected.imageQuery, selected.id, selected.name)}  loading="lazy" decoding="async" />
                <button onClick={() => setSelected(null)} aria-label={t('common.close')} className="absolute top-3 right-3 w-8 h-8 rounded-full bg-background/70 backdrop-blur-md flex items-center justify-center text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <X className="w-4 h-4" />
                </button>
                {sample ? <SampleChip className="absolute top-3 left-3" /> : (
                  <span className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-background/70 backdrop-blur-md border border-border/50 text-[9px] font-bold uppercase tracking-wider text-foreground">
                    {categoryLabel(selected.category)}
                  </span>
                )}
              </div>
              <div className="p-5 space-y-3">
                <div>
                  <h3 className="text-xl font-display font-bold text-foreground">{selected.name}</h3>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
                    <span>{categoryLabel(selected.category)}</span>
                    <span>·</span>
                    <span>{distanceLabel(selected)}</span>
                  </div>
                </div>
                {(() => {
                  // A real place no local has told us about yet shows facts only —
                  // never a description, interim or otherwise. The labelled sample
                  // catalogue keeps its own (made-up, marked) text.
                  if (!sample && !hasLocalKnowledge(selected)) {
                    const facts = placeFacts(selected);
                    // Only highlights the fact chips don't already say (area, kind, price).
                    const said = [facts.area, facts.category, facts.category && categoryLabel(facts.category), facts.priceLevel, facts.hoursToday]
                      .filter((x): x is string => !!x).map((x) => x.trim().toLowerCase());
                    const extra = (interimFor(selected.id)?.highlights ?? [])
                      .filter((h) => !said.includes(h.trim().toLowerCase()));
                    return (
                      <>
                        <FactsCard facts={facts} extra={extra} />
                        <SampleStory poiId={UUID_RE.test(selected.id) ? selected.id : null} />
                      </>
                    );
                  }
                  return (
                    <>
                      {selected.description && <p className="text-sm text-muted-foreground leading-relaxed">{selected.description}</p>}
                      {selected.highlights.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {selected.highlights.map((h) => (
                            <span key={h} className="px-2 py-0.5 rounded-full bg-secondary text-[10px] text-foreground">{h}</span>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    onClick={() => { handleTogglePick(selected); setSelected(null); }}
                    className="h-11 rounded-xl bg-gradient-accent text-accent-foreground text-sm font-bold glow-accent flex items-center justify-center gap-1.5"
                  >
                    {pickedIds.has(selected.id) ? <><Check className="w-4 h-4" /> {t('explore.pickedLabel')}</> : <><Plus className="w-4 h-4" /> {t('explore.pick')}</>}
                  </button>
                  <button
                    onClick={() => {
                      // The route map shows a Routte, not one place — open this
                      // place in Maps. A sample venue has nowhere to open.
                      if (sample) { toast(t('sample.noDirections')); return; }
                      openPlace({ placeId: selected.placeId, name: selected.name, lat: selected.lat, lng: selected.lng });
                    }}
                    className="h-11 rounded-xl border hairline surface-2 text-sm font-medium text-foreground"
                  >
                    {t('explore.viewOnMap')}

                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Location picker */}
      <AnimatePresence>
        {showLocation && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center"
            onClick={() => setShowLocation(false)}
          >
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'tween', duration: 0.25 }}
              className="w-full max-w-lg md:max-w-xl bg-card rounded-t-3xl md:rounded-3xl md:my-8 p-5 space-y-4 max-h-[80vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center"><div className="w-10 h-1 rounded-full bg-border" /></div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-display font-bold text-foreground">{t('explore.chooseLocation')}</span>
                <button onClick={() => setShowLocation(false)} aria-label={t('common.close')}><X className="w-4 h-4 text-muted-foreground" /></button>

              </div>
              <CityPicker onPick={handleSelectLocation} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filters sheet */}
      <AnimatePresence>
        {showFilters && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center"
            onClick={() => setShowFilters(false)}
          >
            <motion.div
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'tween', duration: 0.25 }}
              className="w-full max-w-lg md:max-w-2xl bg-card rounded-t-3xl md:rounded-3xl md:my-8 p-5 space-y-4 max-h-[85vh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-center"><div className="w-10 h-1 rounded-full bg-border" /></div>
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-display font-bold text-foreground">{t('explore.filters.title')}</h2>
                  <p className="text-[11px] text-muted-foreground">{sorted.length} {t('explore.items', { n: sorted.length })}</p>
                </div>
                <button onClick={() => setShowFilters(false)} className="w-8 h-8 rounded-full surface-2 flex items-center justify-center text-muted-foreground">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="overflow-y-auto space-y-5 pb-2">
                {/* Interests */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground">{t('explore.filters.interests')}</span>
                    {userInterests.length > 0 && (
                      <button onClick={() => setInterestFilter(userInterests)} className="text-[10px] font-bold text-accent">
                        {t('explore.filters.useMyInterests')}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_INTERESTS.map((it) => {
                      const Icon = it.icon;
                      const sel = interestFilter.includes(it.id);
                      return (
                        <button
                          key={it.id}
                          onClick={() => setInterestFilter(sel ? interestFilter.filter((x) => x !== it.id) : [...interestFilter, it.id])}
                          className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-full border text-[11px] font-bold transition-colors ${
                            sel ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-foreground'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          {it.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Price */}
                <div className="space-y-2">
                  <span className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground">{t('explore.filters.price')}</span>
                  <div className="flex gap-1.5">
                    {['$', '$$', '$$$', '$$$$'].map((p) => {
                      const sel = priceFilter.includes(p);
                      return (
                        <button
                          key={p}
                          onClick={() => setPriceFilter(sel ? priceFilter.filter((x) => x !== p) : [...priceFilter, p])}
                          className={`flex-1 h-10 rounded-xl border text-xs font-bold transition-colors ${
                            sel ? 'border-accent bg-coral-light text-accent' : 'border-border surface-2 text-foreground'
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Open now */}
                <button
                  onClick={() => setOpenNowOnly(!openNowOnly)}
                  className={`w-full flex items-center justify-between p-3 rounded-2xl border ${openNowOnly ? 'border-accent bg-coral-light' : 'border-border surface-2'}`}
                >
                  <span className={`text-sm font-bold ${openNowOnly ? 'text-accent' : 'text-foreground'}`}>{t('explore.filters.openNow')}</span>
                  <span className={`w-9 h-5 rounded-full p-0.5 transition-colors ${openNowOnly ? 'bg-accent' : 'bg-border'}`}>
                    <span className={`block w-4 h-4 rounded-full bg-background transition-transform ${openNowOnly ? 'translate-x-4' : ''}`} />
                  </span>
                </button>

                {/* Sort */}
                <div className="space-y-2">
                  <span className="text-[10px] font-mono-data font-bold uppercase tracking-wider text-muted-foreground">{t('explore.filters.sort')}</span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl surface-2">
                    {(['trending', 'nearest'] as const).map((s) => {
                      const sel = sortBy === s;
                      return (
                        <button
                          key={s}
                          onClick={() => setSortBy(s)}
                          className={`relative h-10 rounded-xl text-[11px] font-bold transition-colors ${sel ? 'text-accent-foreground' : 'text-muted-foreground'}`}
                        >
                          {sel && <motion.span layoutId="filter-sort" className="absolute inset-0 rounded-xl bg-gradient-accent" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                          <span className="relative">{t(`explore.filters.sort${s.charAt(0).toUpperCase() + s.slice(1)}`)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={clearAllFilters}
                  className="flex-1 h-12 rounded-2xl border border-border surface-2 text-sm font-bold text-foreground"
                >
                  {t('explore.filters.clearAll')}
                </button>
                <button
                  onClick={() => setShowFilters(false)}
                  className="flex-1 h-12 rounded-2xl bg-gradient-accent text-accent-foreground font-bold text-sm glow-accent"
                >
                  {t('explore.filters.apply')}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
};

export default Explore;
