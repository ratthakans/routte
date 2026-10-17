import { describe, it, expect } from 'vitest';
import { isWalkFree, WALK_FREE_UNTIL, isWalkPaywallCode } from './walkAccess';

describe('Walk Mode free window', () => {
  it('ends at 31 Jan 2027 23:59:59 Bangkok time', () => {
    expect(WALK_FREE_UNTIL).toBe('2027-01-31T23:59:59+07:00');
    expect(isWalkFree(new Date('2026-12-19T12:00:00+07:00'))).toBe(true);
    expect(isWalkFree(new Date('2027-01-31T23:59:59+07:00'))).toBe(true);
    // 31 Jan 17:00 UTC is already 1 Feb 00:00 in Bangkok
    expect(isWalkFree(new Date('2027-01-31T17:00:00Z'))).toBe(false);
    expect(isWalkFree(Date.parse('2027-02-01T09:00:00+07:00'))).toBe(false);
  });
  it('knows the paywall codes', () => {
    expect(isWalkPaywallCode('free_limit')).toBe(true);
    expect(isWalkPaywallCode('pro_required')).toBe(true);
    expect(isWalkPaywallCode('no_pois')).toBe(false);
    expect(isWalkPaywallCode(undefined)).toBe(false);
  });
});
