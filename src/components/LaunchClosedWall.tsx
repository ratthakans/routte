import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Hourglass, LogOut } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface Props {
  /** Server-supplied copy (public.app_launch), shown instead of the defaults. */
  title?: string | null;
  message?: string | null;
}

/**
 * Shown to a signed-in member who isn't on the pre-launch list. The account is
 * kept; they get in automatically once Routte opens. Sign out is offered so a
 * listed person on a shared phone can switch accounts.
 */
const LaunchClosedWall = ({ title, message }: Props) => {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const signOut = async () => {
    setBusy(true);
    const { error } = await supabase.auth.signOut();
    if (error) await supabase.auth.signOut({ scope: 'local' });
    setBusy(false);
  };
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-background px-8 text-center safe-area-top">
      <div className="w-16 h-16 rounded-2xl bg-accent/12 border border-accent/25 flex items-center justify-center mb-5">
        <Hourglass className="w-7 h-7 text-accent" />
      </div>
      <h1 className="text-xl font-display font-bold text-foreground mb-2">{title || t('walls.launchTitle')}</h1>
      <p className="text-sm text-muted-foreground leading-relaxed max-w-xs mb-8">{message || t('walls.launchBody')}</p>
      <button
        onClick={signOut}
        disabled={busy}
        className="h-11 px-6 rounded-2xl border border-border text-sm font-medium text-foreground flex items-center gap-2 disabled:opacity-50"
      >
        <LogOut className="w-4 h-4" /> {t('walls.launchSignOut')}
      </button>
    </div>
  );
};

export default LaunchClosedWall;
