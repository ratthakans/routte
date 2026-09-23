import { describe, it, expect } from 'vitest';
import { interactionPoiId } from './interactions';

describe('interactionPoiId', () => {
  it('keeps a generate-route catalog key as it is', () => {
    // The route engine hands catalog stops over as placeId 'db:<uuid>'.
    // Re-prefixing produced 'gp:db:<uuid>', which no venue stat ever matched.
    expect(interactionPoiId({ id: 'stop_0', placeId: 'db:0b6b2a8e-7a44-4a2b-9d3e-3f7f2d1c9a10' }))
      .toBe('db:0b6b2a8e-7a44-4a2b-9d3e-3f7f2d1c9a10');
  });

  it('prefixes a bare Google place id', () => {
    expect(interactionPoiId({ id: 'stop_1', placeId: 'ChIJN1t_tDeuEmsRUsoyG83frY4' }))
      .toBe('gp:ChIJN1t_tDeuEmsRUsoyG83frY4');
  });

  it('prefers the catalog id when there is one', () => {
    expect(interactionPoiId({ dbId: 'abc', placeId: 'ChIJ' })).toBe('db:abc');
    expect(interactionPoiId({ id: '0b6b2a8e-7a44-4a2b-9d3e-3f7f2d1c9a10' })).toBe('db:0b6b2a8e-7a44-4a2b-9d3e-3f7f2d1c9a10');
  });

  it('returns null when there is nothing to key on', () => {
    expect(interactionPoiId({ id: 'stop_2' })).toBeNull();
  });
});
