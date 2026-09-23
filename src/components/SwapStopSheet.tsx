import { motion, AnimatePresence } from 'framer-motion';
import { X, Loader2, Star, MapPin, SkipForward, Heart } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import { useRouteStore } from '@/stores/useRouteStore';
import type { RouteStop } from '@/data/mockData';
import { vibrate } from '@/lib/geo';

interface Props {
  open: boolean;
  onClose: () => void;
  currentStop: RouteStop | null;
  /** Replace with a brand-new stop */
  onReplace: (newStop: RouteStop) => void;
  /** Skip the next stop entirely */
  onSkip: () => void;
  transport?: 'walk' | 'bike' | 'motorbike' | 'car';
}

type Candidate = {
  placeId: string;
  name: string;
  type: 'public' | 'commercial';
  primaryType: string;
  category: string;
  lat: number;
  lng: number;
  rating: number;
  reviews: number;
  address?: string;
  photoUrl?: string;
};

const SwapStopSheet = ({ open, onClose, currentStop, onReplace, onSkip, transport = 'walk' }: Props) => {
  const { t } = useTranslation();
  const wishlist = useRouteStore((s) => s.wishlist);
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [tab, setTab] = useState<'nearby' | 'wishlist'>('nearby');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !currentStop?.lat || !currentStop?.lng) return;
    setLoading(true);
    setErr(null);
    supabase.functions
      .invoke('swap-stop', {
        body: {
          lat: currentStop.lat,
          lng: currentStop.lng,
          type: currentStop.type || 'public',
          excludeIds: currentStop.placeId ? [currentStop.placeId] : [],
          transport,
        },
      })
      .then(({ data, error }) => {
        if (error) setErr(error.message);
        else setCandidates(data?.candidates || []);
      })
      .catch((e) => setErr(String(e)))
      .finally(() => setLoading(false));
  }, [open, currentStop, transport]);

  const replaceWithCandidate = (c: Candidate) => {
    vibrate(20);
    const next: RouteStop = {
      id: `stop_${c.placeId}`,
      name: c.name,
      time: currentStop?.time ?? '',
      category: c.category || 'Place',
      mood: currentStop?.mood ?? 'Curated',
      distance: '—',
      rating: c.rating,
      reviews: c.reviews,
      description: c.address || c.name,
      highlights: [],
      openingHours: '—',
      crowdLevel: 'Moderate',
      imageQuery: c.name,
      type: c.type,
      placeId: c.placeId,
      lat: c.lat,
      lng: c.lng,
      photoUrl: c.photoUrl,
      address: c.address,
      primaryType: c.primaryType,
      trustLevel: 'discovered',
    };
    onReplace(next);
    onClose();
  };

  const replaceWithWishlist = (p: RouteStop) => {
    vibrate(20);
    onReplace({ ...p, time: currentStop?.time ?? p.time });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-background/70 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="w-full md:max-w-lg bg-card border-t md:border border-border rounded-t-3xl md:rounded-3xl md:my-8 max-h-[80dvh] flex flex-col overflow-hidden"
          >
            <header className="flex items-center justify-between px-5 py-4 border-b border-border/50">
              <div>
                <h2 className="text-base font-display font-bold text-foreground">
                  {t('activeTrip.swap.title', 'Swap next stop')}
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  {t('activeTrip.swap.subtitle', 'Pick a replacement or skip')}
                </p>
              </div>
              <button onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full surface-2 flex items-center justify-center text-foreground">
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="flex items-center gap-2 px-5 pt-3">
              {(['nearby', 'wishlist'] as const).map((id) => {
                const sel = tab === id;
                return (
                  <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`relative px-3.5 h-8 rounded-full text-xs font-bold transition-colors ${sel ? 'text-accent-foreground' : 'text-muted-foreground'}`}
                  >
                    {sel && <motion.span layoutId="swap-tab-pill" className="absolute inset-0 rounded-full bg-gradient-accent" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                    <span className="relative">
                      {id === 'nearby'
                        ? t('activeTrip.swap.nearby', 'Nearby')
                        : t('activeTrip.swap.wishlist', 'Wishlist')}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2">
              {tab === 'nearby' && (
                <>
                  {loading && (
                    <div className="flex items-center justify-center py-10 text-muted-foreground text-sm">
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      {t('common.loading', 'Loading…')}
                    </div>
                  )}
                  {err && (
                    <p className="text-xs text-destructive py-2">{err}</p>
                  )}
                  {!loading && candidates.length === 0 && !err && (
                    <p className="text-xs text-muted-foreground py-6 text-center">
                      {t('activeTrip.swap.empty', 'No alternatives nearby.')}
                    </p>
                  )}
                  {candidates.map((c) => (
                    <button
                      key={c.placeId}
                      onClick={() => replaceWithCandidate(c)}
                      className="w-full flex items-center gap-3 p-2.5 rounded-2xl surface-2 hover:bg-secondary/60 transition-colors text-left"
                    >
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-secondary shrink-0">
                        {c.photoUrl ? (
                          <img src={c.photoUrl} alt={c.name} className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                            <MapPin className="w-5 h-5" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-foreground truncate">{c.name}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{c.category}</p>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] text-muted-foreground">
                          <span className="flex items-center gap-0.5">
                            <Star className="w-2.5 h-2.5 fill-accent text-accent" />
                            {c.rating?.toFixed(1) ?? '—'}
                          </span>
                          <span>· {c.reviews?.toLocaleString() ?? 0} reviews</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </>
              )}

              {tab === 'wishlist' && (
                <>
                  {wishlist.length === 0 && (
                    <p className="text-xs text-muted-foreground py-6 text-center flex flex-col items-center gap-2">
                      <Heart className="w-5 h-5" />
                      {t('activeTrip.swap.noWishlist', 'Your wishlist is empty.')}
                    </p>
                  )}
                  {wishlist.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => replaceWithWishlist(p)}
                      className="w-full flex items-center gap-3 p-2.5 rounded-2xl surface-2 hover:bg-secondary/60 transition-colors text-left"
                    >
                      <div className="w-14 h-14 rounded-xl overflow-hidden bg-secondary shrink-0">
                        {p.photoUrl ? (
                          <img src={p.photoUrl} alt={p.name} className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                            <MapPin className="w-5 h-5" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-foreground truncate">{p.name}</p>
                        <p className="text-[11px] text-muted-foreground truncate">{p.category}</p>
                      </div>
                    </button>
                  ))}
                </>
              )}
            </div>

            <footer className="px-5 py-3 border-t border-border/50">
              <button
                onClick={() => {
                  vibrate(20);
                  onSkip();
                  onClose();
                }}
                className="w-full h-11 rounded-xl border border-border text-foreground text-sm font-bold flex items-center justify-center gap-2 hover:bg-secondary transition-colors"
              >
                <SkipForward className="w-4 h-4" />
                {t('activeTrip.swap.skip', 'Skip this stop')}
              </button>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SwapStopSheet;
