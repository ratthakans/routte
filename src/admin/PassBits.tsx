import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { passApi, isMockMode, setMockMode, MOCK_ALLOWED, thb, type AuditRow } from '@/admin/passApi';

export const PageHead = ({ title, hint, actions }: { title: string; hint?: string; actions?: ReactNode }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h1 className="font-display font-bold text-lg">{title}</h1>
      {hint && <p className="text-xs text-muted-foreground mt-0.5 max-w-xl">{hint}</p>}
    </div>
    {actions}
  </div>
);

export const Field = ({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) => (
  <label className={`block space-y-1 ${className}`}>
    <span className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground">{label}</span>
    {children}
  </label>
);

// Shown on every pass screen so nobody mistakes sample data for the real thing.
export const MockBanner = () => {
  const [on, setOn] = useState(isMockMode());
  const flip = () => { setMockMode(!on); setOn(!on); window.location.reload(); };
  if (!MOCK_ALLOWED) return null;      // never offered in production
  if (!on) {
    return (
      <button onClick={flip} className="text-[11px] text-muted-foreground underline self-start">Use sample data</button>
    );
  }
  return (
    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs flex items-center justify-between gap-3">
      <span>Sample data — nothing here is saved to the database.</span>
      <button onClick={flip} className="font-semibold underline shrink-0">Use live data</button>
    </div>
  );
};

export const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';

// eslint-disable-next-line react-refresh/only-export-components
export const downloadCsv = (name: string, rows: (string | number | null)[][]) => {
  const esc = (v: string | number | null) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`; // spreadsheet formula guard
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob(['﻿' + rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/** Persistent inline error (a toast is gone before anyone has read it). */
export const InlineError = ({ message }: { message: string | null }) =>
  message ? <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive break-words">{message}</p> : null;

/** "Showing N of M" with Load more. */
export const ShowingMore = ({ shown, total, onMore, busy }: { shown: number; total: number; onMore: () => void; busy?: boolean }) => (
  <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground pt-1">
    <span>Showing {shown} of {total}</span>
    {total > shown && <Button size="sm" variant="outline" onClick={onMore} disabled={busy}>Load more</Button>}
  </div>
);

const describe = (a: AuditRow): string => {
  const d = a.detail || {};
  switch (a.action) {
    case 'route.status': return `Route ${String(d.from)} → ${String(d.to)}`;
    case 'order.refund': return `Refunded ${thb(Number(d.amount_satang) || 0)}${d.reason ? ` — ${String(d.reason)}` : ''}`;
    case 'payout.build': return `Built ${String(d.payee_kind)} run ${String(d.start)} → ${String(d.end)}`;
    case 'payout.status': return `Run ${String(d.from)} → ${String(d.to)}${d.ref ? ` (ref ${String(d.ref)})` : ''}`;
    case 'guestbook.hide': return `Note hidden — ${String(d.reason)}`;
    case 'guestbook.show': return 'Note shown again';
    case 'settings.sales_open': return d.to === 'true' ? 'Sales opened' : 'Sales closed';
    case 'settings.tax_mode': return `Seller tax mode ${String(d.from)} → ${String(d.to)}`;
    case 'partner.commission': return `Commission ${Number(d.from) / 100}% → ${Number(d.to) / 100}%`;
    default: return a.action;
  }
};

/** Who did what, from admin_actions. */
export const AuditTrail = ({ kind, id, refreshKey }: { kind: string; id: string; refreshKey?: number }) => {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    passApi.audit(kind, id).then((r) => live && setRows(r), (e) => live && setErr((e as Error).message));
    return () => { live = false; };
  }, [kind, id, refreshKey]);
  return (
    <div className="space-y-1">
      <h4 className="text-[11px] font-mono-data uppercase tracking-wider text-muted-foreground">History</h4>
      {err && <p className="text-xs text-destructive">Couldn't load history: {err}</p>}
      {!rows && !err && <p className="text-xs text-muted-foreground">Loading…</p>}
      {rows?.length === 0 && <p className="text-xs text-muted-foreground">No recorded actions yet.</p>}
      <ul className="text-xs divide-y hairline">
        {rows?.map((a) => (
          <li key={a.id} className="py-1.5 flex justify-between gap-3">
            <span className="min-w-0 break-words">{describe(a)}</span>
            <span className="text-muted-foreground shrink-0">{new Date(a.created_at).toLocaleString()} · {a.actor ? a.actor.slice(0, 8) : 'system'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
