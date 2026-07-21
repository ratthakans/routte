import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { supabase } from '@/integrations/supabase/client';

export interface VersionGate {
  blocked: boolean;
  message: string | null;
  installedBuild: number | null;
  requiredBuild: number | null;
}

const OPEN: VersionGate = { blocked: false, message: null, installedBuild: null, requiredBuild: null };

/**
 * Blocks a native build that the server has marked too old to run.
 *
 * Both apps bundle their web assets, so a fix only lands with a new binary —
 * and an out-of-date merchant terminal is actively dangerous: before the
 * 'charging' fix it reported every successful payment as declined, which leads
 * staff to charge the customer twice. This is the lever that stops such a build
 * from staying in service while a replacement works through App Review.
 *
 * Fails OPEN in every failure mode — no network, unreadable row, unparseable
 * build number. A venue mid-service must never be locked out of its till
 * because our database was briefly unreachable; the cost of missing one gate
 * check is far lower than the cost of bricking a working terminal.
 */
export function useMinVersionGate(app: 'member' | 'merchant'): VersionGate {
  const [gate, setGate] = useState<VersionGate>(OPEN);

  useEffect(() => {
    // Web builds are served fresh on every load, so there is nothing to gate.
    if (!Capacitor.isNativePlatform()) return;
    let cancelled = false;

    const check = async () => {
      try {
        const { App } = await import('@capacitor/app');
        const info = await App.getInfo();
        const installed = parseInt(info.build, 10);
        if (!Number.isFinite(installed)) return;

        const { data, error } = await supabase
          .from('app_min_versions')
          .select('min_build, message')
          .eq('app', app)
          .maybeSingle();
        if (error || !data) {
          if (error) console.error('min-version check failed', error.message);
          return;
        }

        const required = Number((data as any).min_build);
        if (!Number.isFinite(required) || cancelled) return;

        setGate(installed < required
          ? {
              blocked: true,
              message: (data as any).message ?? null,
              installedBuild: installed,
              requiredBuild: required,
            }
          : OPEN);
      } catch (e) {
        console.error('min-version check threw', String(e));
      }
    };

    check();
    // Re-check when the app comes back to the foreground, so a terminal left
    // open on the counter all day picks up a block without needing a restart.
    let remove: (() => void) | undefined;
    import('@capacitor/app').then(({ App }) => {
      App.addListener('appStateChange', ({ isActive }) => { if (isActive) check(); })
        .then((h) => { remove = () => h.remove(); });
    }).catch(() => { /* listener is a nicety; the launch check already ran */ });

    return () => { cancelled = true; remove?.(); };
  }, [app]);

  return gate;
}
