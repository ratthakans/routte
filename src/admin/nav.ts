import {
  LayoutDashboard, BarChart3, TrendingUp, Inbox, Tag, Activity, Ticket, MessagesSquare, Banknote,
  BookOpen, Radio, Users, ClipboardList, PartyPopper, Ear, Rocket, CalendarDays, MapPin, Route as RouteIcon, Handshake, ShoppingBag, Wallet, PieChart, MessageSquare, Settings,
  type LucideIcon,
} from 'lucide-react';

// One source of truth for admin navigation AND page headers. The shell reads the
// title/subtitle from here, so pages never draw their own header.
export interface NavItem {
  to: string; label: string; icon: LucideIcon; end?: boolean;
  hidden?: boolean;     // reachable by URL, not shown in the sidebar (legacy v8 screens)
  title?: string;       // page heading when it differs from the label
  subtitle?: string;
}
export interface NavGroup { id: string; label: string; items: NavItem[]; collapsed?: boolean }

export const NAV_GROUPS: NavGroup[] = [
  { id: 'today', label: 'Today', items: [
    { to: '/admin', label: 'Today', icon: CalendarDays, end: true, subtitle: 'What needs a person right now.' },
  ] },
  { id: 'marketplace', label: 'Marketplace', items: [
    { to: '/admin/pass-routes', label: 'Routes', icon: RouteIcon, title: 'Route builder', subtitle: 'City → area → Vibe → stops. Each route is one sellable pass.' },
    { to: '/admin/pass-orders', label: 'Orders', icon: ShoppingBag, subtitle: 'Every pass sold, with redemptions per stop. Unredeemed stops on a paid pass are breakage.' },
    { to: '/admin/partners', label: 'Partners', icon: Handshake, subtitle: "Hotels, creators and OTAs. A partner's QR opens the pass page with their ref code, so the sale is attributed to them." },
    { to: '/admin/pass-payouts', label: 'Payouts', icon: Wallet, title: 'Pass payouts', subtitle: 'Merchants bi-weekly on actual redemptions; hotels and creators monthly. Partner commission carries 3% withholding when the partner is a company.' },
    { to: '/admin/pass-reports', label: 'Reports', icon: PieChart, title: 'Pass reports', subtitle: 'Breakage by route and month, partner sales, and redemptions that arrived late.' },
  ] },
  { id: 'content', label: 'Places & content', items: [
    { to: '/admin/venues', label: 'Venues', icon: MapPin, title: 'Venues', subtitle: 'Places, reviews and users.' },
    { to: '/admin/guestbook', label: 'Guestbook', icon: MessageSquare, subtitle: 'Postcard notes guests left at stops. Hide anything that should not be public.' },
    { to: '/admin/stories', label: 'Stories', icon: BookOpen, subtitle: 'Venue stories go live when the venue saves them. Check what went up, tidy the words, or take it down.' },
    { to: '/admin/claims', label: 'Venue claims', icon: Inbox, title: 'Venue claims', subtitle: 'Review and approve business ownership requests.' },
    { to: '/admin/deals', label: 'Perks & deals', icon: Tag, subtitle: 'Approve merchant perks before they go live. Pause anything that misbehaves.' },
    { to: '/admin/live', label: 'Live now', icon: Radio, subtitle: 'Signals venues have posted that are still showing to travellers.' },
  ] },
  { id: 'support', label: 'Support', items: [
    { to: '/admin/support', label: 'Support chat', icon: MessagesSquare, subtitle: 'Conversations from members and partners — reply in real time.' },
    { to: '/admin/inbox', label: 'Leads inbox', icon: Inbox, title: 'Leads inbox', subtitle: 'Waitlist sign-ups and venue requests.' },
  ] },
  { id: 'insights', label: 'Insights', items: [
    { to: '/admin/analytics', label: 'Analytics', icon: BarChart3, subtitle: 'User behaviour and popular places.' },
    { to: '/admin/market', label: 'Market intel', icon: TrendingUp, title: 'Market intelligence', hidden: true },
    { to: '/admin/web-vitals', label: 'Web vitals', icon: Activity },
  ] },
  { id: 'system', label: 'System', items: [
    { to: '/admin/settings', label: 'Settings', icon: Settings, subtitle: 'The sales switch and how Routte is taxed as a seller.' },
    { to: '/admin/launch-controls', label: 'Launch controls', icon: Rocket, hidden: true, subtitle: 'Member gate, allowlist, demo accounts and app versions.' },
  ] },
  { id: 'legacy', label: 'Legacy', collapsed: true, items: [
    { to: '/admin/routte-100', label: 'Routte 100', icon: Users, hidden: true, subtitle: 'Early-access sign-ups from the cancelled launch.' },
    { to: '/admin/launch', label: 'Launch night', icon: PartyPopper, hidden: true, title: 'Launch night guests', subtitle: 'Guests for the cancelled launch night.' },
    { to: '/admin/curate', label: 'Field kit', icon: ClipboardList, hidden: true, subtitle: 'Chiang Mai field-visit kit.' },
    { to: '/admin/first-300', label: 'The First 300', icon: Ear, hidden: true, subtitle: 'Chiang Mai real places to visit and write up.' },
    { to: '/admin/payouts', label: 'Payouts (old)', icon: Banknote, hidden: true, title: 'Payouts (old Stripe-direct model)', subtitle: 'Scan-to-pay volume and commission from the previous model.' },
    { to: '/admin/redemptions', label: 'Redemptions (old)', icon: Ticket, hidden: true, title: 'Redemptions (old Passport model)', subtitle: 'Confirmed redemptions and anomalies from the previous model.' },
  ] },
];

const ALL = NAV_GROUPS.flatMap((g) => g.items);

export const metaFor = (pathname: string): { title: string; subtitle?: string } => {
  if (pathname.startsWith('/admin/poi/')) return { title: 'Venue stats', subtitle: 'Partner dashboard, last 30 days.' };
  const item = ALL.find((i) => i.to === pathname) || ALL.find((i) => i.to !== '/admin' && pathname.startsWith(i.to));
  return item ? { title: item.title || item.label, subtitle: item.subtitle } : { title: 'Admin' };
};

export const groupOf = (pathname: string): string | undefined =>
  NAV_GROUPS.find((g) => g.items.some((i) => (i.end ? pathname === i.to : pathname.startsWith(i.to))))?.id;
