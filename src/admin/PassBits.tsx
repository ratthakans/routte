import { useState, type ReactNode } from 'react';
import { isMockMode, setMockMode } from '@/admin/passApi';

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
