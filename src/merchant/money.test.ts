import { describe, it, expect, beforeAll } from 'vitest';
import i18n from '@/i18n';
import { formatBaht, formatRange, formatTime } from './money';

describe('money and dates', () => {
  beforeAll(async () => { await i18n.changeLanguage('en'); });

  it('formats integer satang once, without float drift', () => {
    expect(formatBaht(129000)).toBe('฿1,290');
    expect(formatBaht(18000)).toBe('฿180');
    expect(formatBaht(122220)).toBe('฿1,222.20');
    expect(formatBaht(54)).toBe('฿0.54');
    expect(formatBaht(0)).toBe('฿0');
  });

  it('formats a payout period as a range, not a bare M/D/Y date', () => {
    expect(formatRange('2026-12-01', '2026-12-14')).toBe('1–14 Dec 2026');
    expect(formatRange('2026-11-27', '2026-12-10')).toBe('27 Nov–10 Dec 2026');
  });

  it('shows Thailand 24-hour time whatever the phone zone', () => {
    expect(formatTime('2026-12-02T02:12:00Z')).toBe('09:12');
  });
});
