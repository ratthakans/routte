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
