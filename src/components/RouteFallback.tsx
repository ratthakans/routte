import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Delayed loader — hides spinner for the first 140ms so cached-chunk
 *  transitions feel instant and avoid a "flash of spinner". */
const RouteFallback = () => {
  const { t } = useTranslation();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 140);
    return () => clearTimeout(t);
  }, []);
  if (!show) return <div className="min-h-screen bg-background" aria-hidden />;
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-accent border-t-transparent animate-spin" />
        <span className="text-[10px] font-mono-data uppercase tracking-[0.24em] text-muted-foreground">{t('system.loading')}</span>
      </div>
    </div>
  );
};

export default RouteFallback;
