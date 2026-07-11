import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QrCode, Tag, TrendingUp, Menu } from 'lucide-react';

const TABS = [
  { to: '/', icon: QrCode, labelKey: 'merchant.nav.home' },
  { to: '/deals', icon: Tag, labelKey: 'merchant.nav.perks' },
  { to: '/insights', icon: TrendingUp, labelKey: 'merchant.nav.insights' },
  { to: '/more', icon: Menu, labelKey: 'merchant.nav.more' },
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
