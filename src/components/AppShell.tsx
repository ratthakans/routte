import { ReactNode } from 'react';
import BottomNav from './BottomNav';

/**
 * App shell for the tabbed screens. Routte is an app-first product, so on the
 * web we present it as the app: a single centered ~480px column at every
 * viewport (on a phone that's just full-width), with the BottomNav pinned to
 * the bottom of that column — never a stretched desktop layout.
 */
const AppShell = ({ children }: { children: ReactNode }) => {
  return (
    <div className="min-h-dvh w-full bg-background text-foreground">
      {/* overflow-x-hidden matches the full-bleed wrapper in App.tsx. Without it
          the tabbed screens (Home/Explore/Profile/Passport) were the only ones
          that could scroll sideways when a child — a long place name, a wide
          card — outgrew the 480px column. */}
      <div className="relative mx-auto w-full max-w-[480px] min-h-dvh overflow-x-hidden">
        <main className="min-h-dvh relative safe-area-top">
          {children}
        </main>
        {/* BottomNav — pinned to the app column, centered on desktop */}
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] z-40">
          <BottomNav />
        </div>
      </div>
    </div>
  );
};

export default AppShell;
