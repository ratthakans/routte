import { useTranslation } from 'react-i18next';
import { MapPin, Lock } from 'lucide-react';
import { LIVE_CITIES, COMING_CITIES } from '@/lib/cities';
import { useRouteStore } from '@/stores/useRouteStore';

/**
 * The cities list inside the location sheets on Home and Explore. Open cities
 * can be picked; the next ones are shown, greyed, so "one city at a time" is
 * something the traveller can see rather than a dead end.
 */
const CityPicker = ({ onPick }: { onPick: (label: string) => void }) => {
  const { t, i18n } = useTranslation();
  const name = (c: { label: string; th: string }) => (i18n.language === 'th' ? c.th : c.label.split(',')[0]);
  // A city chosen here is the member's call, not a guess: marked before the
  // caller stores it, so Home's GPS auto-detect leaves it alone from now on.
  const pick = (label: string) => {
    useRouteStore.getState().setLocationSource('manual');
    onPick(label);
  };
  return (
    <div className="space-y-1">
      {LIVE_CITIES.map((c) => (
        <button key={c.key} onClick={() => pick(c.label)}
          className="w-full flex items-center gap-3 p-3 rounded-xl hover:bg-secondary/50 transition-colors text-left">
          <MapPin className="w-4 h-4 text-accent" />
          <span className="text-sm text-foreground flex-1">{name(c)}</span>
          <span className="text-[10px] font-bold uppercase tracking-wider text-accent">{t('cities.live')}</span>
        </button>
      ))}
      <p className="pt-3 px-1 text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('cities.comingTitle')}</p>
      {COMING_CITIES.map((c) => (
        <div key={c.key} aria-disabled className="w-full flex items-center gap-3 p-3 rounded-xl text-left opacity-50">
          <Lock className="w-4 h-4 text-muted-foreground" />
          <span className="text-sm text-foreground flex-1">{name(c)}</span>
          <span className="text-[10px] text-muted-foreground">{t('cities.soon')}</span>
        </div>
      ))}
    </div>
  );
};

export default CityPicker;
