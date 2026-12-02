import i18n from '@/i18n';

/** Integer satang → "฿1,290" / "฿1,222.20". The one place money is formatted. */
export function formatBaht(satang: number): string {
  const whole = Math.trunc(satang) % 100 === 0;
  return `฿${(satang / 100).toLocaleString('en-US', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`;
}

const lang = () => (i18n.language?.startsWith('th') ? 'th-TH' : 'en-GB');

/** 24-hour clock in Thailand, whatever the phone's own zone. */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Bangkok' });
}

export function formatDay(isoOrDate: string): string {
  return new Date(isoOrDate).toLocaleDateString(lang(), { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' });
}

/** "1–14 Dec 2026" */
export function formatRange(start: string, end: string): string {
  const s = new Date(start), e = new Date(end);
  const sameMonth = s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear();
  const tz = { timeZone: 'UTC' as const };
  const l = lang();
  const left = s.toLocaleDateString(l, sameMonth ? { day: 'numeric', ...tz } : { day: 'numeric', month: 'short', ...tz });
  const right = e.toLocaleDateString(l, { day: 'numeric', month: 'short', year: 'numeric', ...tz });
  return `${left}–${right}`;
}
