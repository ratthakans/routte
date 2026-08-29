/**
 * Minimal .ics calendar export for a ROUTTE.
 * One VEVENT per stop, chained by dwell time + transit gap.
 * No external deps — works offline.
 */
import type { GeneratedRoute, RouteStop } from '@/data/mockData';

const DAYPART_START_HOUR: Record<string, number> = {
  morning: 8, afternoon: 13, evening: 17, night: 20,
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Local-time formatter (floating, no TZ) → 20260522T080000 */
const fmtLocal = (d: Date) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

const esc = (s: string) =>
  (s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

const foldLine = (line: string): string => {
  // RFC 5545: lines should be ≤75 octets, continuations begin with a space
  if (line.length <= 75) return line;
  const chunks: string[] = [];
  let i = 0;
  while (i < line.length) {
    chunks.push((i === 0 ? '' : ' ') + line.slice(i, i + 73));
    i += 73;
  }
  return chunks.join('\r\n');
};

export const generateRouteIcs = (route: GeneratedRoute, startDate?: Date): string => {
  const start = startDate ?? new Date();
  const hour = DAYPART_START_HOUR[route.daypart || 'morning'] ?? 9;
  start.setHours(hour, 0, 0, 0);

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ROUTTE//ORIONS VÆST//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(route.name)}`,
  ];

  let cursor = new Date(start);
  const dtstamp = fmtLocal(new Date());

  route.stops.forEach((stop: RouteStop, idx) => {
    const dwell = Math.max(15, stop.dwellMinutes ?? 45);
    const stopStart = new Date(cursor);
    const stopEnd = new Date(cursor.getTime() + dwell * 60_000);

    const uid = `${(stop.id || `stop-${idx}`)}-${cursor.getTime()}@routte.to`;
    const summary = `${idx + 1}. ${stop.name}`;
    const locParts = [stop.name, route.city].filter(Boolean);
    const url = stop.lat && stop.lng
      ? `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${stop.name} ${route.city}`)}`;
    const desc = [
      stop.description || stop.category,
      stop.chapterTitle ? `Chapter: ${stop.chapterTitle}` : '',
      `Part of: ${route.name}`,
    ].filter(Boolean).join('\n');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART:${fmtLocal(stopStart)}`);
    lines.push(`DTEND:${fmtLocal(stopEnd)}`);
    lines.push(foldLine(`SUMMARY:${esc(summary)}`));
    lines.push(foldLine(`LOCATION:${esc(locParts.join(', '))}`));
    lines.push(foldLine(`DESCRIPTION:${esc(desc)}`));
    lines.push(foldLine(`URL:${url}`));
    if (stop.lat && stop.lng) lines.push(`GEO:${stop.lat};${stop.lng}`);
    lines.push('END:VEVENT');

    // 15-min transit buffer between stops (rough heuristic)
    cursor = new Date(stopEnd.getTime() + 15 * 60_000);
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
};

/**
 * Unwired — nothing in the app calls this yet.
 *
 * Before it is: the anchor-download below does nothing in WKWebView, which has
 * no download handling for blob: URLs. On device this needs to go out through
 * @capacitor/share the way src/lib/shareImage.ts does — write the .ics to the
 * cache directory and hand iOS the file URI. Wiring it up as-is would ship a
 * button that silently does nothing, which is the bug that cost this app three
 * separate fixes already.
 */
export const downloadRouteIcs = (route: GeneratedRoute) => {
  const ics = generateRouteIcs(route);
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${route.name.replace(/[^\w\-]+/g, '_').slice(0, 60) || 'routte'}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
