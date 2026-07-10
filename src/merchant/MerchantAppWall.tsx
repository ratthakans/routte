import { Store, Share, PlusSquare, Smartphone } from 'lucide-react';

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
const MerchantAppWall = () => (
  <div className="min-h-screen bg-background flex flex-col items-center justify-center px-8 text-center safe-area-top">
    <div className="w-16 h-16 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center glow-accent mb-5">
      <Store className="w-8 h-8" />
    </div>
    <p className="text-[10px] font-mono-data uppercase tracking-[0.28em] text-accent mb-2">Routte Merchant</p>
    <h1 className="text-2xl font-display font-bold text-foreground leading-tight">
      Your counter tools live in the app
    </h1>
    <p className="text-sm text-muted-foreground mt-2 max-w-[300px]">
      Install Routte Merchant to your phone's home screen — scanning, charging and daily totals work best there.
    </p>

    <div className="mt-6 w-full max-w-[320px] rounded-2xl border border-border surface-2 p-4 text-left space-y-3">
      <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-muted-foreground">Install on this phone</p>
      <div className="flex items-start gap-2.5 text-[13px] text-foreground">
        <Share className="w-4 h-4 text-accent shrink-0 mt-0.5" />
        <span>iPhone (Safari): tap <b>Share</b> → <b>Add to Home Screen</b></span>
      </div>
      <div className="flex items-start gap-2.5 text-[13px] text-foreground">
        <PlusSquare className="w-4 h-4 text-accent shrink-0 mt-0.5" />
        <span>Android (Chrome): tap <b>⋮</b> → <b>Install app</b></span>
      </div>
      <div className="flex items-start gap-2.5 text-[13px] text-muted-foreground">
        <Smartphone className="w-4 h-4 shrink-0 mt-0.5" />
        <span>Then open <b>Routte Merchant</b> from your home screen and sign in.</span>
      </div>
    </div>
  </div>
);

export default MerchantAppWall;
