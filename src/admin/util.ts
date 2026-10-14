// Small helpers shared by the admin back-office pages.

/** Escape text for interpolation into an HTML email body. */
export const escHtml = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * One CSV field: always quoted, quotes doubled, and a leading = + - @ (or tab /
 * CR) prefixed with ' so Excel/Sheets show it as text instead of running it as
 * a formula — signup fields are written by the public.
 */
export const csvCell = (v: unknown): string => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

/** Build and download a CSV (with a BOM so Excel reads Thai correctly). */
export const downloadCsv = (filename: string, head: string[], rows: unknown[][]) => {
  const text = [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
};

/** Only http(s) URLs become links; anything else (javascript:, data:…) stays text. */
export const isHttpUrl = (v: unknown): v is string => typeof v === 'string' && /^https?:\/\//i.test(v.trim());

/** Split a list for .in() filters, which go in the URL and must stay short. */
export const chunk = <T,>(xs: T[], size = 100): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += size) out.push(xs.slice(i, i + size));
  return out;
};

/**
 * supabase.functions.invoke resolves with { error } instead of throwing, and
 * for a non-2xx reply the useful reason is in the response body. Returns a
 * readable message, or null when the call succeeded.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const invokeErrorMessage = async (error: any, data?: any): Promise<string | null> => {
  if (!error) return data && typeof data === 'object' && data.error ? String(data.error) : null;
  try {
    const body = await error.context?.json?.();
    if (body?.error) return String(body.error);
    if (body?.message) return String(body.message);
  } catch { /* body not JSON */ }
  return error.message || 'Request failed';
};
