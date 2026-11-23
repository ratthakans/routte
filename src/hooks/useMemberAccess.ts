import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface MemberAccess {
  /** True once the check has answered (or failed). */
  ready: boolean;
  open: boolean;
  title: string | null;
  message: string | null;
}

const OPEN: MemberAccess = { ready: true, open: true, title: null, message: null };

/**
 * Pre-launch gate: until public.app_launch.member_open is switched on, only
 * people on the list (admins, demo accounts, Routte 100 invites, the launch
 * allowlist) get past sign-in. Everyone else sees the closed screen.
 *
 * Fails OPEN when the server can't answer, like the version gate: a network
 * blip must not lock out someone who is allowed in.
 */
export function useMemberAccess(userId: string | null): MemberAccess {
  const [access, setAccess] = useState<MemberAccess>({ ready: false, open: true, title: null, message: null });

  useEffect(() => {
    if (!userId) { setAccess(OPEN); return; }
    let cancelled = false;
    setAccess((a) => ({ ...a, ready: false }));
    (async () => {
      try {
        const { data, error } = await supabase.rpc('member_access' as never);
        if (cancelled) return;
        if (error || !data) { setAccess(OPEN); return; }
        const d = data as { open?: boolean; title?: string | null; message?: string | null };
        setAccess({ ready: true, open: d.open !== false, title: d.title ?? null, message: d.message ?? null });
      } catch {
        if (!cancelled) setAccess(OPEN);
      }
    })();
    return () => { cancelled = true; };
  }, [userId]);

  return access;
}
