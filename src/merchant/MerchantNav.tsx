import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Home, Store, Radio, TrendingUp } from 'lucide-react';

const TABS = [
  // Home is a house, not a QR glyph: the dashboard's own primary button is a
  // QrCode, so using it here too put the same icon on screen twice meaning two
  // different things. Home also matches the member app's tab bar, which this
  // nav is deliberately styled after.
  // The four things a venue does: see today, tell its story, say what's
  // true right now, see who came. Perks live inside My Place and settings
  // behind the gear on Home — neither is a daily job.
  { to: '/', icon: Home, labelKey: 'merchant.nav.home' },
  { to: '/place', icon: Store, labelKey: 'merchant.nav.place' },
  { to: '/update', icon: Radio, labelKey: 'merchant.nav.update' },
  { to: '/insights', icon: TrendingUp, labelKey: 'merchant.nav.insights' },
] as const;

/**
 * Bottom tab bar for the merchant app — styled to match the member app's
 * floating pill nav (centered app column, glass pill) so the two products
 * feel like one family.
 */
const MerchantNav = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { pathname } = useLocation();
  return (
    <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pointer-events-none">
      <nav className="pointer-events-auto rounded-2xl glass-strong shadow-elevated grid grid-cols-4 px-1.5 py-1.5">
        {TABS.map((tab) => {
          const active = pathname === tab.to;
          return (
            <button key={tab.to} onClick={() => navigate(tab.to)}
              className={`relative flex flex-col items-center gap-1 py-2 rounded-xl transition-colors ${active ? 'text-accent-foreground' : 'text-muted-foreground'}`}>
              {active && <span className="absolute inset-0 rounded-xl bg-gradient-accent" />}
              <tab.icon className="relative w-5 h-5" />
              <span className="relative text-[10px] font-medium">{t(tab.labelKey)}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export default MerchantNav;
