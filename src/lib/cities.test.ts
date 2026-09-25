import { describe, it, expect } from 'vitest';
import { isLiveCity } from './cities';

describe('isLiveCity', () => {
  it('knows Chiang Mai in any of the shapes a location arrives in', () => {
    expect(isLiveCity('Chiang Mai, Thailand')).toBe(true);
    expect(isLiveCity('Nimmanhaemin, Chiang Mai')).toBe(true);
    expect(isLiveCity('เชียงใหม่')).toBe(true);
  });
  it('is honest about cities that are not open yet', () => {
    expect(isLiveCity('Bangkok, Thailand')).toBe(false);
    expect(isLiveCity('Cupertino, CA')).toBe(false);
    expect(isLiveCity('')).toBe(false);
  });
});

describe('sample catalogue location', () => {
  it('tells the sample city apart and finds the real one behind it', async () => {
    const { isSampleLocation, realLocation, SAMPLE_LOCATION, cityDisplayName } = await import('./cities');
    expect(isSampleLocation(SAMPLE_LOCATION)).toBe(true);
    expect(isSampleLocation('Chiang Mai, Thailand')).toBe(false);
    expect(isSampleLocation(null)).toBe(false);
    expect(realLocation(SAMPLE_LOCATION)).toBe('Chiang Mai, Thailand');
    expect(realLocation('Chiang Mai, Thailand')).toBe('Chiang Mai, Thailand');
    // Shown to a Thai reader as the city itself — the "sample" label is separate.
    expect(cityDisplayName(SAMPLE_LOCATION, 'th')).toBe('เชียงใหม่');
  });
});
