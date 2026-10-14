import { AlertTriangle, X } from 'lucide-react';
import { useState } from 'react';
import { useMapsStatus } from '@/hooks/useMapsStatus';
import { useTranslation } from 'react-i18next';

const DISMISS_KEY = 'routte-maps-banner-dismissed';

export default function MapsStatusBanner() {
  const { t } = useTranslation();
  const { status } = useMapsStatus(true);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISS_KEY) === '1');

  if (!status || dismissed) return null;
  // Only a confirmed problem with Maps is worth a red bar in a traveller's
  // face. 'degraded' (one probe slow) and 'unknown' (probe unreachable) are
  // ours to watch, not theirs. Mounted by App only on in-app routes.
  if (status.overall !== 'blocked' && status.overall !== 'missing_credentials') return null;

  const isBlocked = status.overall === 'blocked';

  return (
    <div className="sticky top-0 z-50 w-full bg-destructive/95 text-destructive-foreground backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2 text-sm">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <div className="flex-1 truncate">
          {/* Our own words in the member's language — never the probe's raw
              English message. */}
          {isBlocked ? t('system.mapsBlocked') : t('system.mapsUnavailable')}
        </div>
        <button
          onClick={() => { sessionStorage.setItem(DISMISS_KEY, '1'); setDismissed(true); }}
          className="rounded-full p-1 hover:bg-background/20"
          aria-label={t('system.dismiss')}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
