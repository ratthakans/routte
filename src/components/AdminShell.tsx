import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, ExternalLink } from 'lucide-react';
import { NAV_GROUPS, metaFor, groupOf } from '@/admin/nav';
import { ActionsSlotContext } from '@/admin/shellContext';

// Every admin page renders inside this shell: grouped sidebar, one page header
// (title + subtitle from admin/nav.ts, actions via <PageActions>) and one content
// width. Pages draw none of that themselves.
const linkCls = (isActive: boolean) =>
  `flex items-center gap-2.5 px-3 h-[30px] rounded-lg text-[13px] transition-colors ${
    isActive
      ? 'bg-gradient-accent text-accent-foreground font-semibold'
      : 'text-muted-foreground hover:text-foreground hover:bg-secondary/60'
  }`;

const AdminShell = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const meta = metaFor(pathname);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const current = groupOf(pathname);

  // Hidden items (legacy v8 screens) stay reachable by URL but are not in the sidebar.
  const items = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.hidden) })).filter((g) => g.items.length > 0);
  const isOpen = (id: string, collapsed?: boolean) => open[id] ?? (!collapsed || current === id);

  return (
    <div className="min-h-screen flex w-full bg-background text-foreground">
      <aside className="hidden md:flex w-56 shrink-0 flex-col border-r hairline surface-1 sticky top-0 h-screen">
        <div className="px-4 py-3.5 border-b hairline flex items-center gap-2">
          <div className="w-7 h-7 rounded-md bg-gradient-accent flex items-center justify-center text-accent-foreground font-display font-bold text-xs">R</div>
          <div>
            <div className="font-logo text-sm leading-none">ROUTTE</div>
            <div className="text-[9px] font-mono-data text-muted-foreground uppercase tracking-wider">Admin</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto p-2 space-y-1" aria-label="Admin">
          {items.map((g) => {
            const expanded = isOpen(g.id, g.collapsed);
            return (
              <div key={g.id}>
                {g.id !== 'today' && (
                  g.collapsed ? (
                    <button onClick={() => setOpen((o) => ({ ...o, [g.id]: !expanded }))} aria-expanded={expanded}
                      className="w-full flex items-center justify-between px-3 py-1 text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground/70 hover:text-muted-foreground">
                      {g.label} <ChevronDown className={`w-3 h-3 transition-transform ${expanded ? '' : '-rotate-90'}`} />
                    </button>
                  ) : (
                    <div className="px-3 py-0.5 text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground/70">{g.label}</div>
                  )
                )}
                {expanded && (
                  <div className="space-y-0.5">
                    {g.items.map((n) => (
                      <NavLink key={n.to} to={n.to} end={n.end ?? false} className={({ isActive }) => linkCls(isActive)}>
                        <n.icon className="w-4 h-4 shrink-0" /> {n.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        <div className="p-3 border-t hairline">
          <a href="https://routte.to" target="_blank" rel="noreferrer" className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5">
            <ExternalLink className="w-3.5 h-3.5" /> Live app
          </a>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Nav — mobile (horizontal scroll, every item including Legacy) */}
        <div className="md:hidden flex items-center gap-1 px-3 py-2 border-b hairline surface-1 overflow-x-auto">
          {items.flatMap((g) => g.items).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end ?? false}
              className={({ isActive }) => `text-[11px] whitespace-nowrap px-2.5 py-1.5 rounded-lg ${isActive ? 'bg-gradient-accent text-accent-foreground font-semibold' : 'text-muted-foreground'}`}>
              {n.label}
            </NavLink>
          ))}
        </div>

        <main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8 w-full max-w-6xl mx-auto">
          <header className="flex flex-wrap items-start justify-between gap-4 mb-5">
            <div className="min-w-0">
              <h1 className="text-2xl font-display font-bold tracking-tight">{meta.title}</h1>
              {meta.subtitle && <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{meta.subtitle}</p>}
            </div>
            <div ref={setSlot} className="shrink-0 flex flex-wrap items-center gap-2 empty:hidden" />
          </header>
          <ActionsSlotContext.Provider value={slot}>{children}</ActionsSlotContext.Provider>
        </main>
      </div>
    </div>
  );
};

export default AdminShell;
