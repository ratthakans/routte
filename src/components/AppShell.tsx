import { ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Home, User, Compass, Settings, Bell } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { useRouteStore } from '@/stores/useRouteStore';
import BottomNav from './BottomNav';

const navItemDefs = [
  { to: '/home', icon: Home, key: 'routte' },
  { to: '/explore', icon: Compass, key: 'explore' },
  { to: '/profile', icon: User, key: 'you' },
] as const;


/**
 * Responsive app shell:
 *  - md+ : permanent side rail (240px) + flex-1 main
 *  - <md : edge-to-edge content + BottomNav
 */
const AppShell = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const unread = useRouteStore((s) => s.notifications.filter((n) => !n.read).length);


  return (
    <div className="min-h-dvh w-full bg-background text-foreground md:flex">
      {/* Side rail — md+ */}
      <aside className="hidden md:flex sticky top-0 h-dvh w-60 shrink-0 border-r hairline surface-1 flex-col z-30" aria-label="Primary">
        <div className="px-5 py-5 flex items-center justify-between">
          <span className="font-logo text-lg">ROUTTE</span>
          <span className="text-[9px] font-mono-data px-1.5 py-0.5 rounded bg-accent/10 text-accent">v1</span>
        </div>

        <nav className="flex-1 px-3 space-y-1">
          {navItemDefs.map(({ to, icon: Icon, key }) => {
            const active = pathname === to;
            const label = t(`nav.${key}`);
            return (
              <NavLink
                key={to}
                to={to}
                className="relative group flex items-center gap-3 px-3 h-10 rounded-lg text-sm transition-colors"
              >
                {active && (
                  <motion.span
                    layoutId="rail-pill"
                    className="absolute inset-0 rounded-lg bg-gradient-accent"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  />
                )}
                <Icon className={`relative w-4 h-4 ${active ? 'text-accent-foreground' : 'text-muted-foreground group-hover:text-foreground'}`} />
                <span className={`relative font-medium ${active ? 'text-accent-foreground' : 'text-muted-foreground group-hover:text-foreground'}`}>{label}</span>
              </NavLink>
            );
          })}
        </nav>


        <div className="px-3 py-3 border-t hairline space-y-1">
          <button
            onClick={() => navigate('/notifications')}
            className="relative w-full flex items-center gap-3 px-3 h-10 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
          >
            <Bell className="w-4 h-4" />
            <span className="font-medium">{t('nav.notifications')}</span>
            {unread > 0 && (
              <span className="ml-auto w-2 h-2 rounded-full bg-accent" />
            )}
          </button>
          <button
            onClick={() => navigate('/profile')}
            className="w-full flex items-center gap-3 px-3 h-10 rounded-lg text-sm text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors"
          >
            <Settings className="w-4 h-4" />
            <span className="font-medium">{t('nav.settings')}</span>

          </button>
        </div>
      </aside>

      {/* Main — top inset clears the notch/status bar on native (mobile only) */}
      <main className="flex-1 min-w-0 min-h-dvh relative safe-area-top md:pt-0">
        {children}
      </main>

      {/* BottomNav — mobile only, mounted once */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40">
        <BottomNav />
      </div>
    </div>
  );
};

export default AppShell;
