// The perks a member can actually use, on the first screen they see.
//
// Reaching the QR is one tap now, but a button labelled "Perk" means nothing to
// someone who has never been told there are any — and Home said nothing about
// them at all. It opened on "Where are we going today?" and three rails of
// places. So the app's one irreplaceable feature was invisible on the screen
// everyone starts from, and the nav button people were meant to find had no
// reason to be pressed.
//
// This is the smallest honest fix: name the venues, name the discount, and put
// the running total of what the member has already saved next to it — the
// number that makes coming back worth it.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Ticket, ChevronRight, TrendingUp } from 'lucide-react';
import { getMemberPerks, getStamps, type MemberPerk } from '@/lib/passport';
import { supabase } from '@/integrations/supabase/client';
import { usePassportQR } from '@/components/PassportQRProvider';
import { haptic } from '@/lib/haptic';
import { track } from '@/lib/analytics';
import { categoryLabel } from '@/lib/labels';

const PerksRail = ({ city }: { city?: string }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { openQR } = usePassportQR();
  const [perks, setPerks] = useState<MemberPerk[] | null>(null);
  const [saved, setSaved] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const rows = await getMemberPerks(city);
        if (alive) setPerks(rows);
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;
        const { savedTotal } = await getStamps(user.id);
        if (alive) setSaved(savedTotal);
      } catch {
        // A rail that cannot load is a rail that does not render — never an
        // error on the first screen of the app.
        if (alive) setPerks([]);
      }
    })();
    return () => { alive = false; };
  }, [city]);

  // Still loading, or this city has no partners yet. An empty rail saying
  // "0 perks" would read as a broken app rather than an early one; the venue
  // network is thin by city on purpose, and Home has three other rails.
  if (!perks || perks.length === 0) return null;

  return (
    <section className="pt-5">
      <div className="px-5 flex items-end justify-between gap-3 mb-2.5">
        <div className="min-w-0">
          <p className="text-[10px] font-mono-data uppercase tracking-[0.18em] text-accent">
            {t('perksRail.eyebrow')}
          </p>
          <p className="text-sm font-display font-bold text-foreground truncate">
            {t('perksRail.count', { count: perks.length })}
          </p>
        </div>
        {saved > 0 && (
          <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-mono-data text-muted-foreground">
            <TrendingUp className="w-3 h-3 text-accent" />
            {t('perksRail.saved', { amount: saved.toLocaleString() })}
          </span>
        )}
      </div>

      <div className="flex gap-2.5 overflow-x-auto no-scrollbar px-5 pb-1">
        {perks.slice(0, 8).map((p) => (
          <motion.button
            key={p.dealId}
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              haptic('light');
              track('perk_rail_tapped', { poi: p.poiName });
              openQR('home_perks_rail');
            }}
            className="shrink-0 w-[170px] text-left rounded-2xl border border-border surface-2 p-3 hover:border-accent/40 transition-colors"
          >
            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-accent">
              <Ticket className="w-3 h-3" /> {p.valueDesc}
            </span>
            <p className="mt-1.5 text-[13px] font-display font-bold text-foreground leading-tight line-clamp-2">
              {p.poiName}
            </p>
            {p.category && (
              <p className="mt-0.5 text-[11px] text-muted-foreground truncate">{categoryLabel(p.category)}</p>
            )}
          </motion.button>
        ))}

        <button
          onClick={() => { haptic('light'); navigate('/perks-map'); }}
          className="shrink-0 w-[92px] rounded-2xl border border-dashed border-border flex flex-col items-center justify-center gap-1 text-muted-foreground hover:text-foreground hover:border-accent/40 transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
          <span className="text-[10px] font-bold">{t('perksRail.seeMap')}</span>
        </button>
      </div>
    </section>
  );
};

export default PerksRail;
