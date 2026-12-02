import { ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, BarChart3, TrendingUp, Inbox, Tag, Activity,
  ExternalLink, Ticket, MessagesSquare, Banknote, BookOpen, Radio, Users, ClipboardList, PartyPopper, Ear, Rocket, Route as RouteIcon, Handshake, ShoppingBag, Wallet,
} from 'lucide-react';

// Single source of truth for admin navigation. Every admin page renders inside
// this shell, so the sidebar/header stay fixed and only the content swaps when
// you switch menus — no more whole-page layout jumps.
const NAV = [
  // Daily curation first — the First 300 is the October job — then the
  // network, then money, then the internal tools.
  { to: '/admin', label: 'Overview · POIs', icon: LayoutDashboard, end: true },
  { to: '/admin/pass-routes', label: 'Route builder', icon: RouteIcon },
  { to: '/admin/partners', label: 'Partners', icon: Handshake },
  { to: '/admin/pass-orders', label: 'Pass orders', icon: ShoppingBag },
  { to: '/admin/pass-payouts', label: 'Pass payouts', icon: Wallet },
  { to: '/admin/first-300', label: 'The First 300', icon: Ear },
  { to: '/admin/curate', label: 'Field kit', icon: ClipboardList },
  { to: '/admin/stories', label: 'Stories', icon: BookOpen },
  { to: '/admin/claims', label: 'Venue Claims', icon: Inbox },
  { to: '/admin/live', label: 'Live now', icon: Radio },
  { to: '/admin/routte-100', label: 'Routte 100', icon: Users },
  { to: '/admin/launch-controls', label: 'Launch controls', icon: Rocket },
  { to: '/admin/launch', label: 'Launch night', icon: PartyPopper },
  { to: '/admin/deals', label: 'Perks & Deals', icon: Tag },
  { to: '/admin/redemptions', label: 'Redemptions', icon: Ticket },
  { to: '/admin/payouts', label: 'Payouts', icon: Banknote },
  { to: '/admin/support', label: 'Support Chat', icon: MessagesSquare },
  { to: '/admin/inbox', label: 'Leads Inbox', icon: Inbox },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/market', label: 'Market Intel', icon: TrendingUp },
  { to: '/admin/web-vitals', label: 'Web Vitals', icon: Activity },
] as const;

const linkCls = (isActive: boolean) =>
  `flex items-center gap-3 px-3 h-9 rounded-lg text-sm transition-colors ${
    isActive
      ? 'bg-gradient-accent text-accent-foreground font-semibold'
      : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
  }`;

const AdminShell = ({ title, subtitle, actions, children }: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) => (
  <div className="min-h-screen flex w-full bg-background text-foreground">
    {/* Sidebar — desktop */}
    <aside className="hidden md:flex w-56 shrink-0 flex-col border-r hairline surface-1 sticky top-0 h-screen">
      <div className="px-4 py-4 border-b hairline flex items-center gap-2">
        <div className="w-7 h-7 rounded-md bg-gradient-accent flex items-center justify-center text-accent-foreground font-display font-bold text-xs">R</div>
        <div>
          <div className="font-logo text-sm leading-none">ROUTTE</div>
          <div className="text-[9px] font-mono-data text-muted-foreground uppercase tracking-wider">Admin</div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto p-2 space-y-0.5">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={'end' in n ? n.end : false} className={({ isActive }) => linkCls(isActive)}>
            <n.icon className="w-4 h-4 shrink-0" /> {n.label}
          </NavLink>
        ))}
      </nav>
      <div className="p-3 border-t hairline">
        <a href="https://routte.to" target="_blank" rel="noreferrer" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5">
          <ExternalLink className="w-3.5 h-3.5" /> Live app
        </a>
      </div>
    </aside>

    <div className="flex-1 min-w-0 flex flex-col">
      {/* Nav — mobile (horizontal scroll) */}
      <div className="md:hidden flex items-center gap-1 px-3 py-2 border-b hairline surface-1 overflow-x-auto">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={'end' in n ? n.end : false}
            className={({ isActive }) => `text-[11px] whitespace-nowrap px-2.5 py-1.5 rounded-lg ${isActive ? 'bg-gradient-accent text-accent-foreground font-bold' : 'text-muted-foreground'}`}>
            {n.label}
          </NavLink>
        ))}
      </div>

      <main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8 w-full max-w-[1400px] mx-auto">
        {(title || actions) && (
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              {title && <h1 className="text-2xl font-display font-bold tracking-tight">{title}</h1>}
              {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
            </div>
            {actions && <div className="shrink-0 flex items-center gap-2">{actions}</div>}
          </div>
        )}
        {children}
      </main>
    </div>
  </div>
);

export default AdminShell;
