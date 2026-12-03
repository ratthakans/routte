'use client';
import { WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useOnline } from '@/shared/hooks/useOnline';

/** A persistent strip while the device is offline (docs/ui-rules.md, States). */
const OfflineBanner = () => {
  const { t } = useTranslation();
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" aria-live="polite" className="fixed top-0 inset-x-0 z-[100] mx-auto max-w-md px-3 pt-[max(0.5rem,calc(env(safe-area-inset-top)+0.25rem))]">
      <div className="flex items-center gap-2 rounded-xl bg-destructive/95 backdrop-blur text-destructive-foreground px-3 py-2 shadow-lg">
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <p className="text-xs font-semibold">{t('system.offline')}</p>
      </div>
    </div>
  );
};

export default OfflineBanner;
