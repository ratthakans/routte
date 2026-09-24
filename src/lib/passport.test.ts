import { describe, it, expect } from 'vitest';
import { estimateSaved, TIER_META } from './passport';

describe('estimateSaved', () => {
  it('computes a percentage discount from the bill', () => {
    expect(estimateSaved('15% off', 200)).toBe(30);
    expect(estimateSaved('10% off', 250)).toBe(25);
  });

  it('rounds to the nearest baht', () => {
    expect(estimateSaved('15% off', 199)).toBe(30); // 29.85 -> 30
  });

  it('treats a freebie as the item value (the recorded bill)', () => {
    expect(estimateSaved('Free filter coffee', 60)).toBe(60);
  });

  it('is zero when there is no bill or no discount', () => {
    expect(estimateSaved('15% off', null)).toBe(0);
    expect(estimateSaved('15% off', 0)).toBe(0);
    expect(estimateSaved(null, 200)).toBe(0);
    expect(estimateSaved('perk', 200)).toBe(0);
  });
});

describe('TIER_META', () => {
  it('offers exactly two tiers — free, and the one you pay for', () => {
    expect(Object.keys(TIER_META).sort()).toEqual(['free', 'pro']);
    expect(TIER_META.free.name).toBe('Routte');
    expect(TIER_META.pro.name).toBe('Routte Pro');
  });

  it('prices the paid tier and leaves the free one priceless', () => {
    expect(TIER_META.pro.price).toContain('฿');
    expect(TIER_META.free.price).toBeUndefined();
  });
});
