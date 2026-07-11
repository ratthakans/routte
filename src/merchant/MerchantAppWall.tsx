import { Store, Share, PlusSquare, Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** True when running as an "app": native Capacitor shell OR an installed PWA
 *  (home-screen standalone). A plain browser tab is not an app. The same
 *  ?preview=1 escape hatch as the member app lets internal testers through. */
export function isMerchantApp(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get('preview') === '1') {
      localStorage.setItem('routte_web_preview', '1');
    }
    if (localStorage.getItem('routte_web_preview') === '1') return true;
  } catch { /* storage unavailable → fall through */ }
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches
    || (navigator as unknown as { standalone?: boolean }).standalone === true;
  const native = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } })
    .Capacitor?.isNativePlatform?.();
  return native || standalone;
}

/** Shown when a signed-in merchant opens the working app in a browser tab —
 *  the tools live in the installed app, not the web. */
const MerchantAppWall = () => {
  const { t } = useTranslation();
  return (
  <div className="min-h-screen bg-background flex flex-col items-center justify-center px-8 text-center safe-area-top">
    <div className="w-16 h-16 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center glow-accent mb-5">
      <Store className="w-8 h-8" />
    </div>
    <p className="text-[10px] font-mono-data uppercase tracking-[0.28em] text-accent mb-2">{t('merchant.wall.eyebrow')}</p>
    <h1 className="text-2xl font-display font-bold text-foreground leading-tight">
      {t('merchant.wall.counterToolsTitle')}
    </h1>
    <p className="text-sm text-muted-foreground mt-2 max-w-[300px]">
      {t('merchant.wall.counterToolsBody')}
    </p>

    <div className="mt-6 w-full max-w-[320px] rounded-2xl border border-border surface-2 p-4 text-left space-y-3">
      <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">{t('merchant.wall.installOnPhone')}</p>
      <div className="flex items-start gap-2.5 text-[13px] text-foreground">
        <Share className="w-4 h-4 text-accent shrink-0 mt-0.5" />
        <span>{t('merchant.wall.iphonePrefix')} <b>{t('merchant.wall.actionShare')}</b> → <b>{t('merchant.wall.actionAddToHome')}</b></span>
      </div>
      <div className="flex items-start gap-2.5 text-[13px] text-foreground">
        <PlusSquare className="w-4 h-4 text-accent shrink-0 mt-0.5" />
        <span>{t('merchant.wall.androidPrefix')} <b>⋮</b> → <b>{t('merchant.wall.actionInstallApp')}</b></span>
      </div>
      <div className="flex items-start gap-2.5 text-[13px] text-muted-foreground">
        <Smartphone className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{t('merchant.wall.thenOpen')} <b>Routte Merchant</b> {t('merchant.wall.fromHomeScreen')}</span>
      </div>
    </div>
  </div>
  );
};

export default MerchantAppWall;
