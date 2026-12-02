import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CloudOff, Wifi } from 'lucide-react';
import { useOnline } from './useOnline';

/**
 * Persistent connection state, on every screen. Staff must never have to guess
 * whether a blank list is "nothing yet" or "no network". Sits at the top in
 * normal flow (so it never covers a header) and says what offline means for
 * the job: perks recorded now sync later, scanning and charging need signal.
 */
const ConnectionStrip = () => {
  const { t } = useTranslation();
  const online = useOnline();
  const [justBack, setJustBack] = useState(false);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (!online) { setWasOffline(true); setJustBack(false); return; }
    if (!wasOffline) return;
    setJustBack(true);
    const id = setTimeout(() => { setJustBack(false); setWasOffline(false); }, 2500);
    return () => clearTimeout(id);
  }, [online, wasOffline]);

  if (online && !justBack) return null;
  const Icon = online ? Wifi : CloudOff;
  return (
    <div
      role="status" aria-live="polite"
      className={`safe-area-top ${online ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}
    >
      <div className="min-h-11 px-4 flex items-center justify-center gap-2 text-sm font-semibold text-center">
        <Icon className="w-4 h-4 shrink-0" />
        <span>{online ? t('merchant.conn.backOnline') : t('merchant.conn.offline')}</span>
      </div>
    </div>
  );
};

export default ConnectionStrip;
