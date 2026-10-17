// Run: npx deno@2.5.6 test --no-lock supabase/functions/_shared/hours.test.ts
import { hoursAt, hoursTodayText, openDuring, openForStay, parseOpenStatus } from './hours.ts';

const eq = (a: unknown, b: unknown, msg = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);
};
const SUN = 0, MON = 1, FRI = 5, SAT = 6;
const at = (h: number, m = 0) => h * 60 + m;

Deno.test('Supachet Studio: Saturday 19:56 is closed, Sunday 19:56 is open', () => {
  const h = 'Mon-Sat 10:00-18:00; Sun 10:00-21:30';
  eq(hoursAt(h, SAT, at(19, 56)).openNow, false, 'Sat 19:56');
  eq(openForStay(h, SAT, at(19, 56), 30), false, 'Sat stay');
  eq(hoursAt(h, SUN, at(19, 56)), { openNow: true, closesInMin: 94, isUnknown: false }, 'Sun 19:56');
  eq(openForStay(h, SAT, at(17, 40), 30), false, 'Sat 17:40 leaves 20 min');
  eq(openForStay(h, SAT, at(17, 20), 30), true, 'Sat 17:20 leaves 40 min');
  eq(openDuring(h, SAT, at(17), at(23)), true, 'Sat evening window has 17:00-17:30');
  eq(openDuring(h, SAT, at(18), at(23)), false, 'Sat after 18:00');
});

Deno.test('crossing midnight', () => {
  const h = 'Mon-Sun 17:00-01:00';
  eq(hoursAt(h, FRI, at(23, 30)), { openNow: true, closesInMin: 90, isUnknown: false });
  // Saturday 00:30 belongs to Friday's opening.
  eq(hoursAt(h, SAT, at(0, 30)).openNow, true, 'Sat 00:30');
  // Minutes past 1440 roll into the next day.
  eq(hoursAt(h, FRI, at(24, 30)).openNow, true, 'Fri 24:30');
  eq(hoursAt(h, SAT, at(1, 30)).openNow, false, 'Sat 01:30');
  eq(hoursAt('Mon-Fri 16:00-00:00', FRI, at(23, 50)), { openNow: true, closesInMin: 10, isUnknown: false }, 'Fri to midnight');
  eq(hoursAt('Mon-Fri 16:00-00:00', SAT, at(0, 10)).openNow, false, 'closed after midnight');
  eq(hoursAt('Mon-Fri 16:00-00:00', SAT, at(17)).openNow, false, 'Sat closed');
  eq(hoursAt('Sat 20:00-02:00', SUN, at(1)).openNow, true, 'Sat → Sun wrap');
});

Deno.test('24 hours, closed, unknown', () => {
  eq(hoursAt('24 hours', MON, at(3)), { openNow: true, closesInMin: null, isUnknown: false });
  eq(hoursAt('Open 24 hours', MON, at(3)).openNow, true);
  eq(hoursAt(null, MON, at(3)).isUnknown, true);
  eq(hoursAt('ask the owner', MON, at(3)).isUnknown, true);
  eq(openForStay(null, SAT, at(19, 56), 30), true, 'unknown is allowed');
  eq(openDuring(undefined, SAT, 0, 60), null);
  eq(hoursAt('Closed', MON, at(12)).openNow, false);
  eq(hoursAt('Tue-Sun 08:00-17:00', MON, at(12)).openNow, false, 'Monday off');
});

Deno.test('split days and lunch breaks', () => {
  const h = 'Mon-Tue 11:00-15:00; Mon-Tue 17:00-21:00; Thu-Sun 11:00-15:00; Thu-Sun 17:00-21:00';
  eq(hoursAt(h, MON, at(16)).openNow, false, 'lunch break');
  eq(hoursAt(h, MON, at(18)).openNow, true);
  eq(hoursAt(h, 3, at(12)).openNow, false, 'Wednesday off');
  eq(hoursTodayText(h, new Date(Date.UTC(2026, 9, 17, 12))), '11:00-15:00, 17:00-21:00', 'Sat text');
});

Deno.test('Google weekday text', () => {
  const g = 'Monday: 9:00 AM – 5:00 PM; Tuesday: Closed; Wednesday: 6:00 – 10:00 PM; Thursday: Open 24 hours; Friday: 11:00 AM – 2:00 AM; Saturday: 12:00 PM – 12:00 AM; Sunday: Closed';
  eq(hoursAt(g, MON, at(16, 59)).openNow, true);
  eq(hoursAt(g, MON, at(17)).openNow, false);
  eq(hoursAt(g, 2, at(12)).openNow, false, 'Tuesday closed');
  eq(hoursAt(g, 3, at(18, 30)).openNow, true, 'Wed 6 PM');
  eq(hoursAt(g, 3, at(7)).openNow, false, 'Wed 7 AM');
  eq(hoursAt(g, 4, at(3)).openNow, true, 'Thu 24h');
  eq(hoursAt(g, SAT, at(1, 30)).openNow, true, 'Fri until 2 AM');
  eq(hoursAt(g, SAT, at(23, 59)).openNow, true, 'Sat to midnight');
  eq(hoursAt(g, SUN, at(0, 30)).openNow, false, 'Sun closed');
});

Deno.test('parseOpenStatus keeps its old contract', () => {
  // Saturday 2026-10-17 19:56 Bangkok, carried in UTC fields.
  const sat = new Date(Date.UTC(2026, 9, 17, 19, 56));
  eq(parseOpenStatus('Mon-Sat 10:00-18:00; Sun 10:00-21:30', sat), { openNow: false, closesInMin: 0, isUnknown: false });
  eq(parseOpenStatus('Mon-Sun 09:00-22:00', sat), { openNow: true, closesInMin: 124, isUnknown: false });
  eq(parseOpenStatus('08:00-17:00', sat).openNow, false);
});
