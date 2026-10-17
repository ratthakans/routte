// Opening-hours parser. Pure (no Deno, no network) so it can be unit-tested
// with `npx deno@2.5.6 test supabase/functions/_shared/hours.test.ts`.
//
// Accepts the catalogue's format and Google's weekday text:
//   "08:00-17:00"
//   "Mon-Sun 09:00-22:00"
//   "Mon-Sat 10:00-18:00; Sun 10:00-21:30"
//   "Mon-Sun 17:00-01:00"                      (crosses midnight)
//   "Mon-Tue 11:00-15:00; Mon-Tue 17:00-21:00"
//   "24 hours" / "24/7" / "Open 24 hours"
//   "Monday: 9:00 AM – 5:00 PM; Tuesday: Closed"  (Google weekdayDescriptions)
// Days are 0=Sun..6=Sat. Times are minutes from midnight; a time past 1440
// is the next day (an evening day can run past midnight).

const DOW_MAP: Record<string, number> = {
  sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6,
};
const WEEK = 7 * 1440;

const expandDayRange = (raw: string): Set<number> => {
  const out = new Set<number>();
  const norm = raw.toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?/g, '$1')
    .replace(/:\s*$/, '');
  if (/\b(daily|every\s*day|everyday)\b/.test(norm)) { for (let i = 0; i < 7; i++) out.add(i); return out; }
  norm.split(/,|&|\band\b/).forEach((chunk) => {
    const m = chunk.trim().match(/^([a-z]{3})(?:\s*-\s*([a-z]{3}))?$/);
    if (!m) return;
    const a = DOW_MAP[m[1]]; const b = m[2] ? DOW_MAP[m[2]] : a;
    if (a == null || b == null) return;
    let i = a;
    while (true) { out.add(i); if (i === b) break; i = (i + 1) % 7; }
  });
  return out;
};

// "9", "9:30", "0930", with an optional am/pm.
const TIME_RANGE_RE =
  /(\d{1,2})(?::?(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\s*(?:-|–|—|to)\s*(\d{1,2})(?::?(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/gi;

const toMin = (h: number, m: number, ap: string | undefined): number => {
  const a = ap?.toLowerCase().replace(/\./g, '');
  if (a === 'am' && h === 12) h = 0;
  else if (a === 'pm' && h < 12) h += 12;
  return h * 60 + m;
};

/** One opening span on the week's clock: [start, end) in minutes from Sunday 00:00. */
type Span = [number, number];

/**
 * The week's opening spans, 'always' for 24h, or null when the text says
 * nothing readable (unknown hours — never a reason to block a stop).
 */
export function parseWeeklyHours(opening: string | null | undefined): Span[] | 'always' | null {
  const txt = (opening || '').trim().toLowerCase();
  if (!txt) return null;
  const spans: Span[] = [];
  let understood = false;
  let alwaysAll = false;
  for (const block of txt.split(/;|\||\n/).map((s) => s.trim()).filter(Boolean)) {
    TIME_RANGE_RE.lastIndex = 0;
    const first = TIME_RANGE_RE.exec(block);
    const is24 = /24\s*\/?\s*7|24\s*hours?|always\s+open|open\s+24/.test(block);
    // The day words sit before the first time ("Mon-Sat", "Monday:").
    const cut = first ? first.index : is24 ? block.search(/open\s+24|24\s*hours?|24\s*\/?\s*7|always/) : block.indexOf(':') >= 0 ? block.indexOf(':') : block.search(/closed/);
    const dayPart = cut > 0 ? block.slice(0, cut).trim() : '';
    const parsedDays = dayPart ? expandDayRange(dayPart) : new Set<number>();
    const days = parsedDays.size ? [...parsedDays] : [0, 1, 2, 3, 4, 5, 6];
    if (is24) {
      understood = true;
      if (!parsedDays.size) alwaysAll = true;
      for (const d of days) spans.push([d * 1440, d * 1440 + 1440]);
      continue;
    }
    if (!first) {
      if (/closed/.test(block)) understood = true; // that day is closed
      continue;
    }
    TIME_RANGE_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = TIME_RANGE_RE.exec(block))) {
      const h1 = +m[1], m1 = +(m[2] || 0), h2 = +m[4], m2 = +(m[5] || 0);
      if (h1 > 24 || h2 > 24 || m1 > 59 || m2 > 59) continue;
      // Google writes "6:00 – 10:00 PM": the first time borrows the second's suffix.
      let ap1 = m[3];
      const ap2 = m[6];
      if (!ap1 && ap2) {
        const same = toMin(h1, m1, ap2), end = toMin(h2, m2, ap2);
        ap1 = same <= end ? ap2 : (ap2.toLowerCase().startsWith('p') ? 'am' : 'pm');
      }
      const open = toMin(h1, m1, ap1);
      let close = toMin(h2, m2, ap2);
      if (close <= open) close += 1440; // overnight (e.g. 17:00-01:00)
      understood = true;
      for (const d of days) spans.push([d * 1440 + open, d * 1440 + close]);
    }
  }
  if (alwaysAll) return 'always';
  if (!understood) return null;
  return spans;
}

export interface HoursCheck { openNow: boolean; closesInMin: number | null; isUnknown: boolean }

/** Open at `minute` on day `dow`? `minute` may run past 1440 (next day). */
export function hoursAt(opening: string | null | undefined, dow: number, minute: number): HoursCheck {
  const w = parseWeeklyHours(opening);
  if (w === null) return { openNow: true, closesInMin: null, isUnknown: true };
  if (w === 'always') return { openNow: true, closesInMin: null, isUnknown: false };
  const t = (((dow * 1440 + minute) % WEEK) + WEEK) % WEEK;
  // Spans as absolute ranges, also shifted a week back (Sat 23:00-01:00 reaches Sun).
  const ranges: Span[] = w.flatMap(([a, b]) => [[a, b], [a - WEEK, b - WEEK]] as Span[]).sort((x, y) => x[0] - y[0]);
  const hit = ranges.find(([a, b]) => t >= a && t < b);
  if (!hit) return { openNow: false, closesInMin: 0, isUnknown: false };
  // Back-to-back spans ("Mon 18:00-24:00; Tue 00:00-02:00") are one stretch.
  let end = hit[1];
  for (const [a, b] of ranges) if (a <= end && b > end) end = b;
  return { openNow: true, closesInMin: end - t >= WEEK ? null : end - t, isUnknown: false };
}

/**
 * Can a guest arrive at `minute` on `dow` and stay `stayMin` minutes before it
 * closes? Unknown hours → true (allowed, as before).
 */
export function openForStay(opening: string | null | undefined, dow: number, minute: number, stayMin: number): boolean {
  const h = hoursAt(opening, dow, minute);
  if (h.isUnknown) return true;
  if (!h.openNow) return false;
  return h.closesInMin == null || h.closesInMin >= stayMin;
}

/**
 * Is the place open for at least `minStay` minutes somewhere in [from, to)
 * on `dow`? null when the hours are unknown.
 */
export function openDuring(opening: string | null | undefined, dow: number, from: number, to: number, minStay = 30): boolean | null {
  const w = parseWeeklyHours(opening);
  if (w === null) return null;
  if (w === 'always') return true;
  for (let t = from; t < to; t += 15) {
    const h = hoursAt(opening, dow, t);
    if (h.openNow && (h.closesInMin == null || h.closesInMin >= Math.min(minStay, to - t))) return true;
  }
  return false;
}

// The edge runtime is UTC and members are on Bangkok time. `atDate` is a
// Bangkok wall-clock time carried in the UTC fields (see bangkokWallClock).
export const bangkokWallClock = (d: Date = new Date()) => new Date(d.getTime() + 7 * 3600_000);

export function parseOpenStatus(opening: string | null | undefined, atDate: Date = bangkokWallClock()): HoursCheck {
  return hoursAt(opening, atDate.getUTCDay(), atDate.getUTCHours() * 60 + atDate.getUTCMinutes());
}

/**
 * Today's opening hours as a short line for a facts card ("08:30-16:30",
 * "08:00-12:00, 13:00-17:00"), from the engine's hours format
 * ("Mon-Fri 09:00-17:00; Sat 10:00-14:00"). `closed` when the format says
 * nothing about today; null when the hours are unknown or unreadable.
 * `atDate` is a Bangkok wall-clock time (see bangkokWallClock).
 */
export function hoursTodayText(opening: string | null | undefined, atDate: Date = bangkokWallClock()): string | 'closed' | null {
  const w = parseWeeklyHours(opening);
  if (w === null) return null;
  if (w === 'always') return '24h';
  const d0 = atDate.getUTCDay() * 1440;
  const hhmm = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const today = w.filter(([a]) => a >= d0 && a < d0 + 1440).sort((x, y) => x[0] - y[0])
    .map(([a, b]) => (b - a >= 1440 ? '24h' : `${hhmm(a)}-${hhmm(b)}`));
  return today.length ? [...new Set(today)].join(', ') : 'closed';
}
