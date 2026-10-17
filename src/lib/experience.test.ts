import { describe, it, expect } from 'vitest';
import { layersOf, layerCount, isRouteReady, hasExperienceColumns, LAYER_COUNT, placeText, hasLocalKnowledge, placeFacts, cleanFacts, hoursToday } from './experience';

const full = {
  name: 'Kad Luang noodles', lat: 18.79, lng: 98.99, opening_hours: '07:00–14:00',
  story: 'Third generation, the same bone broth since 1967.', host_name: 'Pa Noi',
  best_time: ['morning'], moods: ['local'], suggested_for: ['solo'], pairs_with: ['x'],
};

describe('Experience Object layers', () => {
  it('counts all seven on a complete place', () => {
    expect(LAYER_COUNT).toBe(7);
    expect(layerCount(full)).toBe(7);
  });

  it('a pin with no story is only a place', () => {
    const l = layersOf({ name: 'Somewhere', lat: 18.8, lng: 98.9, opening_hours: '09:00–17:00' });
    expect(l.place).toBe(true);
    expect(l.story).toBe(false);
    expect(layerCount({ name: 'Somewhere', lat: 18.8, lng: 98.9, opening_hours: '09:00–17:00' })).toBe(1);
  });

  it('a whitespace story does not count', () => {
    expect(layersOf({ ...full, story: '   ' }).story).toBe(false);
  });

  it('coordinates of 0,0 are an unset place, not a real one', () => {
    expect(layersOf({ ...full, lat: 0, lng: 0 }).place).toBe(false);
  });

  it('falls back to the old single mood column for feeling', () => {
    expect(layersOf({ mood: 'serene' }).feeling).toBe(true);
  });

  it('route-ready needs place, story and moment', () => {
    expect(isRouteReady(full)).toBe(true);
    expect(isRouteReady({ ...full, best_time: [] })).toBe(false);
    expect(isRouteReady({ ...full, story: null })).toBe(false);
  });

  it('detects whether the migration has been applied from the row shape', () => {
    expect(hasExperienceColumns([{ name: 'a' }])).toBe(false);
    expect(hasExperienceColumns([{ name: 'a', story: null }])).toBe(true);
    expect(hasExperienceColumns([])).toBe(false);
  });
});

describe('placeText', () => {
  it('shows local knowledge unlabelled, as before', () => {
    expect(placeText({ story: 'Owner roasts at dawn.' })).toEqual({ show: true, interim: false });
    expect(placeText({ hostName: 'Pim', textOrigin: 'local' })).toEqual({ show: true, interim: false });
    expect(placeText({ live: [{ kind: 'busy' }] })).toEqual({ show: true, interim: false });
  });

  it('never shows prose on an interim stop — even if an old cached route carries some', () => {
    expect(placeText({ textOrigin: 'interim' })).toEqual({ show: false, interim: true });
    expect(placeText({ textOrigin: 'interim', description: 'A 15th-century chedi.' } as any)).toEqual({ show: false, interim: true });
  });

  it('shows nothing without either — old routes without textOrigin included', () => {
    expect(placeText({})).toEqual({ show: false, interim: false });
    expect(placeText({ textOrigin: null })).toEqual({ show: false, interim: false });
    expect(placeText({ textOrigin: 'local' })).toEqual({ show: false, interim: false });
    expect(placeText({ textOrigin: 'engine' })).toEqual({ show: false, interim: false });
  });

  it('never makes interim text count as local knowledge', () => {
    expect(hasLocalKnowledge({ textOrigin: 'interim' } as any)).toBe(false);
  });
});

describe('placeFacts', () => {
  // Fri 16 Oct 2026, 10:00 Bangkok
  const fri = new Date('2026-10-16T03:00:00Z');
  it('uses the server facts, trimmed, and only the known fields', () => {
    expect(cleanFacts({ area: ' Nimman ', hoursToday: '08:00–17:00', category: 'Cafe', priceLevel: '฿฿', description: 'prose' }))
      .toEqual({ area: 'Nimman', hoursToday: '08:00–17:00', category: 'Cafe', priceLevel: '฿฿' });
    expect(cleanFacts({ description: 'prose' })).toBeUndefined();
    expect(cleanFacts('nope')).toBeUndefined();
  });
  it('falls back to the stop category and hours for old cached routes', () => {
    expect(placeFacts({ category: 'Temple', openingHours: '06:00 – 18:00' }, fri)).toEqual({ category: 'Temple', hoursToday: '06:00 – 18:00' });
    expect(placeFacts({ facts: { area: 'Old City' }, category: 'Temple' }, fri)).toMatchObject({ area: 'Old City', category: 'Temple' });
  });
  it("narrows weekday text to today's line (Bangkok time)", () => {
    const week = 'Monday: Closed; Friday: 9:00 AM – 5:00 PM; Saturday: 10:00 AM – 2:00 PM';
    expect(hoursToday(week, fri)).toBe('9:00 AM – 5:00 PM');
    // 23:30 UTC Friday is already Saturday in Bangkok
    expect(hoursToday(week, new Date('2026-10-16T23:30:00Z'))).toBe('10:00 AM – 2:00 PM');
    expect(hoursToday('Monday: Closed', fri)).toBeUndefined();
    expect(hoursToday('', fri)).toBeUndefined();
  });
  it("reads the catalogue's day ranges for today (Bangkok time)", () => {
    const mon = new Date('2026-10-19T03:00:00Z');
    const sat = new Date('2026-10-17T03:00:00Z');
    expect(hoursToday('Tue-Sun 09:00-17:00', fri)).toBe('09:00–17:00');
    expect(hoursToday('Tue-Sun 09:00-17:00', mon)).toBeUndefined();
    expect(hoursToday('Mon-Sun 07:30-17:30', mon)).toBe('07:30–17:30');
    expect(hoursToday('Mon-Fri 08:00-17:00; Sat 09:00-12:00', fri)).toBe('08:00–17:00');
    expect(hoursToday('Mon-Fri 08:00-17:00; Sat 09:00-12:00', sat)).toBe('09:00–12:00');
    expect(hoursToday('Mon-Fri 08:00-17:00; Sat 09:00-12:00', new Date('2026-10-18T03:00:00Z'))).toBeUndefined();
    // Fri-Mon wraps over the week's end; 23:30 UTC Sunday is Monday in Bangkok
    expect(hoursToday('Fri-Mon 18:00-23:00', new Date('2026-10-18T23:30:00Z'))).toBe('18:00–23:00');
    expect(hoursToday('Open 24 hours', mon)).toBe('Open 24 hours');
    expect(hoursToday('07:00 – 17:00', mon)).toBe('07:00 – 17:00');
  });
  it("works out today's hours from the weekly hours, not a frozen line", () => {
    const mon = new Date('2026-10-19T03:00:00Z');
    expect(placeFacts({ facts: { hours: 'Tue-Sun 09:00-17:00', hoursToday: '09:00-17:00' } }, mon).hoursToday).toBeUndefined();
    expect(placeFacts({ facts: { hours: 'Tue-Sun 09:00-17:00' } }, fri).hoursToday).toBe('09:00–17:00');
    // an old route with only the frozen line keeps it
    expect(placeFacts({ facts: { hoursToday: '09:00-17:00' } }, mon).hoursToday).toBe('09:00-17:00');
  });
});
