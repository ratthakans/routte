import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { X, Clock, Users, RefreshCw, Check, Navigation, ExternalLink, Bookmark, Loader2 } from 'lucide-react';
import type { RouteStop } from '@/data/mockData';
import { stopImage, stopTypeLabel } from '@/lib/stopVisual';
import { openPlace } from '@/lib/openMaps';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { categoryLabel } from '@/lib/labels';
import { placeText, placeFacts } from '@/lib/experience';
import StoryCard from '@/components/StoryCard';
import FactsCard from '@/components/FactsCard';
import SampleStory from '@/components/SampleStory';
import { poiIdOf } from '@/lib/sampleStories';
import TruthCheck from '@/components/TruthCheck';
import WhyLine from '@/components/WhyLine';
import LiveChips from '@/components/LiveChips';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { logPoiInteraction } from '@/lib/interactions';
import { useRouteStore } from '@/stores/useRouteStore';
import { isSampleLocation } from '@/lib/cities';
import { SampleChip } from '@/components/SampleNotice';

interface StopModalProps {
  stop: RouteStop;
  transport?: string;
  onClose: () => void;
  onReplace: (newStop: RouteStop) => void;
  onRemove?: () => void;
}

const StopModal = ({ stop, transport = 'walk', onClose, onReplace, onRemove }: StopModalProps) => {
  // A sample venue is made up: no directions to it. "Did it match?" only
  // makes sense once the member is out on the day, not while planning it.
  const sample = useRouteStore((s) => isSampleLocation(s.currentRoute?.city || s.lastLocation));
  const onTrip = useRouteStore((s) => !!s.activeTrip);
  const { t } = useTranslation();
  useEscapeKey(true, onClose);

  // Popularity signal: opening a stop's details counts as a view.
  useEffect(() => { logPoiInteraction(stop, 'viewed'); }, [stop.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Crowd is shown only when the venue itself said so (a live busy/quiet
  // signal). The engine fills crowdLevel with a constant "Moderate" for every
  // stop, and a tile labelled "now" over a constant is a claim nobody made.
  const crowdNow = (stop.live || []).find((l) => l.kind === 'busy' || l.kind === 'quiet')?.kind;
  const [candidates, setCandidates] = useState<RouteStop[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [showSwap, setShowSwap] = useState(false);

  const handleSave = () => {
    const key = 'routte-saved-stops';
    // Parsed defensively, the way lib/merchant.ts and Explore already do it: an
    // entry truncated by a storage-quota failure threw here, and an uncaught
    // throw in a click handler leaves the button permanently dead with no sign
    // of why.
    let existing: RouteStop[] = [];
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(raw)) existing = raw;
    } catch { /* unreadable — start the list over rather than lose the button */ }
    const next = existing.find((s) => s.placeId === stop.placeId)
      ? existing
      : [stop, ...existing].slice(0, 50);
    localStorage.setItem(key, JSON.stringify(next));
    toast.success(t('stop.savedFavorite'));
  };

  const loadCandidates = async () => {
    if (!stop.lat || !stop.lng || !stop.type) {
      toast.error(t('stop.noCoords'));
      return;
    }
    setShowSwap(true);
    setLoadingCandidates(true);
    try {
      const { data, error } = await supabase.functions.invoke('swap-stop', {
        body: {
          lat: stop.lat,
          lng: stop.lng,
          type: stop.type,
          transport,
          excludeIds: [stop.placeId],
        },
      });
      if (error) throw new Error(error.message);
      const cs: RouteStop[] = (data?.candidates || []).map((c: any, i: number) => ({
        id: `cand_${i}`,
        name: c.name,
        time: stop.time,
        category: c.category || c.primaryType || 'Place',
        mood: stop.mood,
        distance: '—',
        // A Routte venue may carry no Google rating — never invent one.
        rating: c.rating ?? 0,
        reviews: c.reviews ?? 0,
        description: '',
        highlights: [],
        openingHours: '',
        crowdLevel: 'Moderate' as const,
        imageQuery: c.type === 'commercial' ? 'coffee shop' : 'thai temple',
        type: c.type,
        placeId: c.placeId,
        lat: c.lat,
        lng: c.lng,
        photoUrl: c.photoUrl,
        address: c.address,
      }));
      setCandidates(cs);
    } catch (e) {
      toast.error(t('stop.loadAltFailed'));
    } finally {
      setLoadingCandidates(false);
    }
  };

  useEffect(() => {
    setShowSwap(false);
    setCandidates([]);
  }, [stop.id]);

  // window.open did nothing on device — see src/lib/openMaps.ts for why.
  const handleNavigate = () => {
    openPlace({ placeId: stop.placeId, name: stop.name, lat: stop.lat, lng: stop.lng });
  };

  const tt = stopTypeLabel(stop);
  // Descriptive text only where a local stands behind it (see placeText).
  // An interim stop shows its facts card instead — never prose.
  const text = placeText(stop);
  const knows = text.show;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="w-full max-w-lg md:max-w-2xl bg-card rounded-t-3xl md:rounded-3xl md:my-8 overflow-hidden max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={stop.name}
      >
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        <div className="overflow-y-auto flex-1 px-5 pb-6">
          <div className="w-full h-48 rounded-2xl overflow-hidden mb-4 relative">
            <img src={stopImage(stop)} alt={stop.name} className="w-full h-full object-cover"  loading="lazy" decoding="async" />
            <div className="absolute inset-0 bg-gradient-to-t from-card/60 to-transparent" />
            <button onClick={onClose} aria-label={t('stop.close')} className="absolute top-3 right-3 w-8 h-8 rounded-full bg-card/80 backdrop-blur-sm flex items-center justify-center text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="w-4 h-4" />
            </button>
            <div className="absolute bottom-3 left-3 flex gap-2">
              {sample && <SampleChip className="self-center" />}
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${tt.classes}`}>{t(tt.label)}</span>
              <span className="px-2.5 py-1 rounded-full bg-card/80 backdrop-blur-sm text-foreground text-[10px] font-medium">{categoryLabel(stop.category)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-xl font-display font-bold text-foreground">{stop.name}</h2>
            <LiveChips live={stop.live} withNote />
            <WhyLine why={stop.why} />
            {/* The place's own story comes before anything the engine wrote about it.
                An interim stop has none yet: no story card, no "confirmed by",
                no host, no prose — only the facts card. */}
            {!text.interim && <StoryCard stop={stop} />}
            {knows && stop.description && <p className="text-sm text-muted-foreground leading-relaxed">{stop.description}</p>}

            {knows && stop.activity && (
              <div className="rounded-xl bg-secondary/60 border border-border/60 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">{t('stop.activity')}</p>
                <p className="text-sm italic font-serif-editorial text-foreground leading-snug">{stop.activity}</p>
              </div>
            )}

            {knows && stop.highlights.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {stop.highlights.map((h) => (
                  <span key={h} className="px-2.5 py-1 rounded-full bg-secondary text-foreground/80 text-xs font-medium">{h}</span>
                ))}
              </div>
            )}
            {!text.show && (stop.facts || text.interim) && (
              <>
                <FactsCard facts={placeFacts(stop)} />
                {/* A labelled sample, never on a sample-city venue or a place a local spoke for */}
                {!sample && <SampleStory poiId={poiIdOf(stop)} />}
              </>
            )}

            {/* No star rating here: Routte doesn't pick by stars, and showing them
                would teach people to choose that way. */}
            <div className={`grid ${crowdNow ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5 pt-2`}>
              <div className="flex flex-col items-center gap-1 p-3 rounded-xl bg-secondary">
                <Clock className="w-4 h-4 text-muted-foreground" />
                <span className="text-sm font-bold text-foreground">{stop.dwellMinutes ?? '—'}{stop.dwellMinutes ? ` ${t('common.min')}` : ''}</span>
                <span className="text-[10px] text-muted-foreground">{t('stop.dwell')}</span>
              </div>
              {crowdNow && (
                <div className="flex flex-col items-center gap-1 p-3 rounded-xl bg-secondary">
                  <Users className="w-4 h-4 text-muted-foreground" />
                  <span className={`text-xs font-bold ${crowdNow === 'quiet' ? 'crowd-quiet' : 'crowd-busy'}`}>{t(`live.${crowdNow}`)}</span>
                  <span className="text-[10px] text-muted-foreground">{t('stop.crowdFromVenue')}</span>
                </div>
              )}
            </div>

            {stop.openingHours && !sample && (
              <p className="text-[12px] text-muted-foreground flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> {t('stop.hours')} {stop.openingHours}</p>
            )}

            {/* Navigate — never to a place that doesn't exist */}
            {sample ? (
              <p className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2.5 text-[12px] text-foreground/90">{t('sample.noDirections')}</p>
            ) : (
            <button
              onClick={handleNavigate}
              className="w-full h-11 rounded-xl bg-secondary border border-border text-foreground text-sm font-medium hover:bg-muted transition-colors flex items-center justify-center gap-2"
            >
              <Navigation className="w-4 h-4" />
              {t('stop.navigate')}
              <ExternalLink className="w-3 h-3" />
            </button>
            )}

            {/* Action buttons */}
            <div className="grid grid-cols-3 gap-2.5">
              <button onClick={loadCandidates} className="h-11 rounded-xl border border-border text-foreground text-sm font-medium hover:bg-secondary transition-colors flex items-center justify-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5" />
                {t('stop.replace')}
              </button>
              <button onClick={handleSave} className="h-11 rounded-xl border border-border text-foreground text-sm font-medium hover:bg-secondary transition-colors flex items-center justify-center gap-1.5">
                <Bookmark className="w-3.5 h-3.5" />
                {t('common.save')}
              </button>
              {onRemove ? (
                <button onClick={() => { onRemove(); onClose(); }} className="h-11 rounded-xl border border-destructive/30 text-destructive text-sm font-medium hover:bg-destructive/10 transition-colors flex items-center justify-center gap-1.5">
                  <X className="w-3.5 h-3.5" />
                  {t('common.remove')}
                </button>
              ) : (
                <button onClick={onClose} className="h-11 rounded-xl bg-accent text-accent-foreground text-sm font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5">
                  <Check className="w-3.5 h-3.5" />
                  {t('stop.confirm')}
                </button>
              )}
            </div>
          </div>

          {/* Swap candidates */}
          {showSwap && (
            <div className="mt-6">
              <h3 className="text-xs font-display font-bold text-foreground mb-3 uppercase tracking-wider flex items-center gap-2">
                {t('stop.swapWith')}
                {loadingCandidates && <Loader2 className="w-3 h-3 animate-spin text-accent" />}
              </h3>
              {!loadingCandidates && candidates.length === 0 && (
                <p className="text-xs text-muted-foreground">{t('stop.noAlternatives')}</p>
              )}
              <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
                {candidates.map((alt) => (
                  <button
                    key={alt.placeId}
                    onClick={() => onReplace(alt)}
                    className="flex-shrink-0 w-44 rounded-xl border border-border bg-card hover:border-accent/30 transition-all text-left overflow-hidden"
                  >
                    <div className="w-full h-24 relative">
                      <img src={stopImage(alt)} alt={alt.name} className="w-full h-full object-cover"  loading="lazy" decoding="async" />
                    </div>
                    <div className="p-2.5">
                      <h4 className="text-xs font-display font-semibold text-foreground truncate">{alt.name}</h4>
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground">
                        <span className="truncate">{categoryLabel(alt.category)}</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {onTrip && !sample && <div className="mt-5"><TruthCheck stop={stop} /></div>}
        </div>
      </motion.div>
    </motion.div>
  );
};

export default StopModal;
