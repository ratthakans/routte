import { Home, Compass, IdCard } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const itemDefs = [
  { to: '/home', icon: Home, key: 'routte' },
  { to: '/explore', icon: Compass, key: 'explore' },
  // Three tabs: make a Routte, see what's around, and you — your Passport,
  // which opens on the QR you show on arrival. The QR used to be its own
  // fourth slot and "You" a separate page; both live here now, with account
  // settings (/profile) one tap behind it, so the tab stays lit there too.
  { to: '/passport', icon: IdCard, key: 'you', also: ['/profile'] },
] as const;


// Auto-hide on scroll down, reveal on scroll up / near top / near bottom.
// Listens in capture phase so it works for both window scroll and inner scroll containers.
const useHideOnScroll = () => {
  const [hidden, setHidden] = useState(false);
  const lastY = useRef<Record<string, number>>({});
  const ticking = useRef(false);

  useEffect(() => {
    const onScroll = (e: Event) => {
      if (ticking.current) return;
      ticking.current = true;
      requestAnimationFrame(() => {
        const target = e.target as (Element | Document);
        const el = target === document
          ? (document.scrollingElement as Element | null) || document.documentElement
          : (target as Element);
        if (!el) { ticking.current = false; return; }

        const key = (el as HTMLElement).tagName + ((el as HTMLElement).className || '');
        const y = (el as HTMLElement).scrollTop ?? 0;
        const viewport = (el as HTMLElement).clientHeight || window.innerHeight;
        const total = (el as HTMLElement).scrollHeight || document.documentElement.scrollHeight;
        const prev = lastY.current[key] ?? y;
        const delta = y - prev;
        const nearTop = y < 80;
        const nearBottom = y + viewport > total - 40;

        if (nearTop || nearBottom) {
          setHidden(false);
        } else if (Math.abs(delta) > 8) {
          setHidden(delta > 0);
        }
        lastY.current[key] = y;
        ticking.current = false;
      });
    };
    // Window-level scroll only (pages now use min-h-screen, not inner scroll containers)
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return hidden;
};

const BottomNav = () => {
  const hidden = useHideOnScroll();
  const { t } = useTranslation();
  return (
    // Safe-area lives ONLY on this outer wrapper — the inner pill previously
    // also applied .safe-area-bottom, doubling the home-indicator inset on
    // real iPhones and making the pill look bloated at the bottom.
    // No z-index here: AppShell already mounts this inside a fixed z-40
    // wrapper, which is its own stacking context, so the old z-30 resolved
    // against nothing and only made the layer map harder to read.
    <div className="sticky bottom-0 px-4 pointer-events-none pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <motion.div
        className="pointer-events-auto mx-auto max-w-xs relative"
        animate={{ y: hidden ? 110 : 0, opacity: hidden ? 0 : 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      >
        <nav className="rounded-2xl glass-strong shadow-elevated">
          <div className="grid grid-cols-3 items-center px-1.5 py-1.5">
            {itemDefs.map((it) => (
              <NavItem key={it.to} to={it.to} icon={it.icon} label={t(`nav.${it.key}`)} also={'also' in it ? it.also : undefined} />
            ))}
          </div>
        </nav>
      </motion.div>
    </div>
  );
};

const NavItem = ({ to, icon: Icon, label, also }: { to: string; icon: any; label: string; also?: readonly string[] }) => {
  const { pathname } = useLocation();
  const lit = (isActive: boolean) => isActive || !!also?.includes(pathname);
  return (
  <NavLink
    to={to}
    className={({ isActive }) =>
      `relative flex flex-col items-center gap-0.5 px-2 py-2 rounded-xl text-[10px] font-medium transition-colors ${
        lit(isActive) ? 'text-accent-foreground' : 'text-muted-foreground hover:text-foreground'
      }`
    }
  >
    {({ isActive: active }) => { const isActive = lit(active); return (
      <>
        {isActive && (
          <motion.span
            layoutId="bottomnav-pill"
            className="absolute inset-0 rounded-xl bg-gradient-accent"
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
          />
        )}
        <Icon className="relative w-4 h-4" />
        <span className="relative">{label}</span>
      </>
    ); }}
  </NavLink>
  );
};


export default BottomNav;
