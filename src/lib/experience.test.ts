import { describe, it, expect } from 'vitest';
import { layersOf, layerCount, isRouteReady, hasExperienceColumns, LAYER_COUNT } from './experience';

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
