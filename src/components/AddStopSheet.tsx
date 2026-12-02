import { motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { X, Loader2, Landmark, Coffee } from 'lucide-react';
import type { RouteStop } from '@/data/mockData';
import { stopImage } from '@/lib/stopVisual';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useEscapeKey } from '@/hooks/useEscapeKey';

interface AddStopSheetProps {
  /** Anchor coordinates — usually the stop BEFORE the insert position */
  anchor: { lat: number; lng: number } | null;
  transport?: string;
  excludeIds?: string[];
  onClose: () => void;
  onPick: (stop: RouteStop) => void;
}

const AddStopSheet = ({ anchor, transport = 'walk', excludeIds = [], onClose, onPick }: AddStopSheetProps) => {
  const { t } = useTranslation();
  useEscapeKey(true, onClose);
  const [type, setType] = useState<'public' | 'commercial'>('commercial');
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<RouteStop[]>([]);

  // Primitive keys: `anchor` and the default `excludeIds` are new objects every render.
  const lat = anchor?.lat;
  const lng = anchor?.lng;
  const excludeKey = excludeIds.join(',');

  const load = useCallback(async () => {
    if (lat == null || lng == null) {
      toast.error(t('addStop.noAnchor'));
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('swap-stop', {
        body: { lat, lng, type, transport, excludeIds: excludeKey ? excludeKey.split(',') : [] },
      });
      if (error) throw new Error(error.message);
      const cs: RouteStop[] = (data?.candidates || []).map((c: any, i: number) => ({
        id: `add_${Date.now()}_${i}`,
        name: c.name,
        time: '',
        category: c.category || c.primaryType || 'Place',
        mood: 'curious',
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
        primaryType: c.primaryType,
        placeId: c.placeId,
        lat: c.lat,
        lng: c.lng,
        photoUrl: c.photoUrl,
        address: c.address,
        routeCategory: c.type === 'commercial' ? 'commercial' : 'culture',
      }));
      setCandidates(cs);
    } catch {
      toast.error(t('addStop.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [lat, lng, type, transport, excludeKey, t]);

  useEffect(() => { load(); }, [load]);

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        className="w-full max-w-lg md:max-w-2xl bg-card rounded-t-3xl md:rounded-3xl md:my-8 overflow-hidden max-h-[82vh] md:max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Add stop"
      >
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-border" />
        </div>

        <div className="px-5 pt-2 pb-3 flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-foreground text-lg">{t('addStop.title')}</h3>
            <p className="text-xs text-muted-foreground">{t('addStop.subtitle')}</p>
          </div>
          <button onClick={onClose} aria-label={t('addStop.close')} className="w-8 h-8 rounded-full bg-secondary flex items-center justify-center text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Type toggle */}
        <div className="px-5 pb-3 flex gap-2">
          {([
            { key: 'commercial', label: t('addStop.food'), icon: Coffee },
            { key: 'public', label: t('addStop.culture'), icon: Landmark },
          ] as const).map(({ key, label, icon: Icon }) => {
            const selected = type === key;
            return (
              <button
                key={key}
                onClick={() => setType(key)}
                className={`flex-1 h-10 rounded-full text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors border ${
                  selected
                    ? 'bg-accent text-accent-foreground border-accent'
                    : 'bg-card text-muted-foreground border-border hover:text-foreground'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {label}
              </button>
            );
          })}
        </div>

        <div className="overflow-y-auto flex-1 px-5 pb-6">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground gap-2 text-sm">
              <Loader2 className="w-4 h-4 animate-spin" /> {t('addStop.loading')}
            </div>
          ) : candidates.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">{t('addStop.empty')}</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {candidates.map((c) => (
                <button
                  key={c.placeId || c.id}
                  onClick={() => onPick(c)}
                  className="rounded-xl border border-border bg-card hover:border-accent/40 transition-all text-left overflow-hidden"
                >
                  <div className="w-full h-24 relative">
                    <img src={stopImage(c)} alt={c.name} className="w-full h-full object-cover"  loading="lazy" decoding="async" />
                  </div>
                  <div className="p-2.5">
                    <h4 className="text-xs font-display font-semibold text-foreground truncate">{c.name}</h4>
                    <div className="flex items-center gap-2 mt-1 text-[10px] text-muted-foreground">
                      <span className="truncate capitalize">{c.category}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

export default AddStopSheet;
