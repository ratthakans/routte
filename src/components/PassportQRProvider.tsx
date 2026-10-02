// One passport QR for the whole app.
//
// The QR is the thing Routte actually does that nothing else does — the route
// and the discount are the same object, and this is where that cashes out, at
// a counter, in about five seconds, with someone waiting. It used to live three
// taps deep inside /passport, and /passport is not in the bottom nav: you went
// Profile → Passport → QR. Worse, the trip screens are full-bleed and carry no
// nav at all, so during an active trip — standing in the partner café the app
// just walked you to — there was no way to reach it without going home first.
//
// So it is mounted once, above the router, and any screen can raise it with a
// single call. The member's name and tier load on first open (they only matter
// as something staff can eyeball) and are cached until the signed-in member
// changes — the provider sits above the router and outlives sign-out, so the
// cache is keyed to the user, or the next person to sign in on this phone would
// show staff the last one's name and tier.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import PassportQR from '@/components/PassportQR';
import { supabase } from '@/integrations/supabase/client';
import { getTier, TIER_META } from '@/lib/passport';
import { chosenName } from '@/lib/memberName';
import { haptic } from '@/lib/haptic';
import { track } from '@/lib/analytics';

interface Ctx { openQR: (surface?: string) => void; closeQR: () => void }

const PassportQRContext = createContext<Ctx>({ openQR: () => {}, closeQR: () => {} });

/**
 * Raise the passport QR from anywhere — `surface` is recorded, so we can see
 * where redemptions actually get started. closeQR exists for the one thing that
 * should dismiss it on the member's behalf: the merchant confirming the perk.
 */
export const usePassportQR = () => useContext(PassportQRContext);

export const PassportQRProvider = ({ children }: { children: ReactNode }) => {
  const [open, setOpen] = useState(false);
  const [identity, setIdentity] = useState({ icon: TIER_META.free.icon, name: '' });
  const loaded = useRef(false);
  // Whose identity is cached, and a generation that bumps when that changes,
  // so a load still in flight for the previous member can't land afterwards.
  const forUser = useRef<string | null | undefined>(undefined);
  const generation = useRef(0);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const id = session?.user?.id ?? null;
      if (id === forUser.current) return;
      const first = forUser.current === undefined;
      forUser.current = id;
      if (first) return; // the session we started with — anything cached is theirs
      generation.current += 1;
      loaded.current = false;
      setIdentity({ icon: TIER_META.free.icon, name: '' });
      if (!id) setOpen(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const openQR = useCallback((surface = 'unknown') => {
    haptic('medium');
    setOpen(true);
    track('passport_qr_opened', { surface });
    // Opening must not wait on the network — the code itself is minted by
    // PassportQR, and the name beside it is decoration that can arrive late.
    if (loaded.current) return;
    loaded.current = true;
    const gen = generation.current;
    void (async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) { loaded.current = false; return; }
        const [tier, prof] = await Promise.all([
          getTier(user.id),
          supabase.from('profiles').select('display_name').eq('user_id', user.id).maybeSingle(),
        ]);
        if (gen !== generation.current) return; // the member changed meanwhile
        // Same rule as Passport and the account page (lib/memberName). No chosen
        // name → the QR shows none, rather than the email's local part.
        const chosen = chosenName((prof.data as { display_name?: string } | null)?.display_name, user.email);
        setIdentity({ icon: TIER_META[tier].icon, name: chosen || '' });
      } catch {
        // Leave the defaults — a missing name never blocks a redemption.
        if (gen === generation.current) loaded.current = false;
      }
    })();
  }, []);

  const closeQR = useCallback(() => setOpen(false), []);

  const value = useMemo(() => ({ openQR, closeQR }), [openQR, closeQR]);

  return (
    <PassportQRContext.Provider value={value}>
      {children}
      <PassportQR
        open={open}
        onClose={() => setOpen(false)}
        tierIcon={identity.icon}
        memberName={identity.name}
      />
    </PassportQRContext.Provider>
  );
};
