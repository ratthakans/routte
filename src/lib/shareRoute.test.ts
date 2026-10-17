import { describe, it, expect } from 'vitest';
import { toSharePayload, trustedPhotoUrl, isShareableRoute } from './shareRoute';
import type { GeneratedRoute } from '@/data/mockData';

const POI = '0f8fad5b-d9cb-469f-a165-70867728950e';
const route = {
  id: 'r_123', name: 'Old City Morning', concept: 'Slow coffee, quiet temples.', city: 'Chiang Mai, Thailand',
  date: 'today', totalDistance: '3 km', momentOfDay: 'x', daypart: 'morning',
  center: { lat: 18.79, lng: 98.98 }, persona: 'solo-introvert', openingLine: 'o',
  _timing: { ms: 1 }, savedId: 'saved-1', brief: 'my anniversary, I hate crowds',
  stops: [
    {
      id: POI, name: 'Ristr8to', time: '08:30', category: 'Coffee', mood: 'm', distance: 'Start', rating: 4.6, reviews: 9,
      description: 'Latte art.', highlights: [], openingHours: '', crowdLevel: 'Quiet', imageQuery: 'coffee shop',
      lat: 18.8, lng: 98.9, placeId: 'db:' + POI, address: '1 Nimman', chapterTitle: 'The first cup',
      story: 'Owner roasts at dawn.', hostName: 'Pim', activity: 'Order the dirty.',
      photoUrl: 'https://test.supabase.co/functions/v1/place-photo?name=places%2Fx%2Fphotos%2Fy&w=600',
    },
    {
      id: 'stop_added_1', name: 'Wat Umong', time: '10:00', category: 'Temple', mood: 'm', distance: '1 km', rating: 0, reviews: 0,
      description: 'Tunnels.', highlights: [], openingHours: '', crowdLevel: 'Quiet', imageQuery: 'thai temple',
      why: 'Cool tunnels for a hot morning.', photoUrl: 'https://evil.example/track.png',
    },
  ],
} as unknown as GeneratedRoute;

describe('toSharePayload', () => {
  it('keeps only public display fields', () => {
    const p = toSharePayload(route) as any;
    expect(Object.keys(p).sort()).toEqual(['city', 'concept', 'daypart', 'name', 'stops']);
    const json = JSON.stringify(p);
    for (const leak of ['center', 'persona', '_timing', 'savedId', 'brief', 'anniversary', 'r_123', 'lat', 'address', 'placeId', 'story', 'hostName']) {
      expect(json).not.toContain(leak);
    }
    expect(p.stops[0]).toMatchObject({ id: POI, name: 'Ristr8to', chapterTitle: 'The first cup', why: 'Order the dirty.' });
    expect(p.stops[1]).toMatchObject({ id: 's2', why: 'Cool tunnels for a hot morning.' });
  });

  it('drops photos the app does not serve', () => {
    const p = toSharePayload(route);
    expect(p.stops[0].photoUrl).toContain('/functions/v1/place-photo');
    expect(p.stops[1].photoUrl).toBeUndefined();
  });
});

describe('toSharePayload — interim text', () => {
  const base = { mood: 'm', distance: '1 km', rating: 0, reviews: 0, highlights: [], openingHours: '', crowdLevel: 'Quiet', imageQuery: 'thai temple', category: 'Temple', time: '10:00' };
  const withStops = (stops: unknown[]) => ({ ...route, stops } as unknown as GeneratedRoute);

  it('carries facts, never the interim prose', () => {
    const p = toSharePayload(withStops([
      { ...base, id: 'a', name: 'Wat Chedi Luang', description: 'A 15th-century chedi.', activity: 'Walk the moat.', why: 'Quiet at noon.', textOrigin: 'interim', highlights: ['ruined chedi'],
        openingHours: '06:00 – 18:00', facts: { area: 'Old City', hoursToday: '06:00 – 18:00', category: 'Temple', priceLevel: 'Free', extra: 'x' } },
    ])) as any;
    expect(p.stops[0]).toMatchObject({ why: 'Quiet at noon.', textOrigin: 'interim', facts: { area: 'Old City', category: 'Temple', priceLevel: 'Free' } });
    // today's hours mean nothing on the day someone else opens the link
    expect(p.stops[0].facts.hoursToday).toBeUndefined();
    const allowed = ['category', 'chapterTitle', 'facts', 'id', 'imageQuery', 'name', 'photoUrl', 'textOrigin', 'time', 'why'];
    for (const k of Object.keys(p.stops[0])) expect(allowed).toContain(k);
    const json = JSON.stringify(p);
    for (const leak of ['15th-century', 'Walk the moat', 'ruined chedi', 'extra']) expect(json).not.toContain(leak);
  });

  it('marks every interim stop, and only interim stops', () => {
    const p = toSharePayload(withStops([
      // interim origin, no facts sent: still marked, with what the stop knows
      { ...base, id: 'a', name: 'A', description: '', why: 'Quiet at noon.', textOrigin: 'interim' },
      // local knowledge: never marked, textOrigin not passed through
      { ...base, id: 'b', name: 'B', description: 'Tunnels.', story: 'Monks dug them.', textOrigin: 'local' },
      // no origin, no local: engine text stays out, as before
      { ...base, id: 'c', name: 'C', description: 'Brick darker than skin.', why: 'Cool tunnels.' },
      // unknown origin values are dropped
      { ...base, id: 'd', name: 'D', description: 'x', why: 'y', textOrigin: 'engine' },
    ])) as any;
    expect(p.stops[0]).toMatchObject({ why: 'Quiet at noon.', textOrigin: 'interim', facts: { category: 'Temple' } });
    expect(p.stops[1]).toMatchObject({ why: 'Tunnels.' });
    expect(p.stops[1].textOrigin).toBeUndefined();
    expect(p.stops[1].facts).toBeUndefined();
    expect(p.stops[2]).toMatchObject({ why: 'Cool tunnels.' });
    expect(p.stops[3]).toMatchObject({ why: 'y' });
    expect(p.stops[3].textOrigin).toBeUndefined();
    expect(JSON.stringify(p)).not.toContain('Brick darker');
  });
});

describe('trustedPhotoUrl', () => {
  it('accepts our proxy and public storage only', () => {
    expect(trustedPhotoUrl('https://test.supabase.co/storage/v1/object/public/poi/a.jpg')).toBeTruthy();
    expect(trustedPhotoUrl('https://test.supabase.co/rest/v1/profiles')).toBeUndefined();
    expect(trustedPhotoUrl('http://test.supabase.co/functions/v1/place-photo')).toBeUndefined();
    expect(trustedPhotoUrl('https://test.supabase.co.evil.example/functions/v1/place-photo')).toBeUndefined();
    expect(trustedPhotoUrl('javascript:alert(1)')).toBeUndefined();
    expect(trustedPhotoUrl(42)).toBeUndefined();
  });
});

describe('isShareableRoute', () => {
  it('refuses sample Routtes', () => {
    expect(isShareableRoute({ city: 'Demo Chiang Mai, Thailand' })).toBe(false);
    expect(isShareableRoute({ city: 'Chiang Mai, Thailand' })).toBe(true);
  });
});
