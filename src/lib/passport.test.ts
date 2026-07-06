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
  it('has the three passport tiers with icons', () => {
    expect(TIER_META.free.name).toBe('Visitor');
    expect(TIER_META.nomad.name).toBe('Routter');
    expect(TIER_META.vip.name).toBe('Vanguard');
    expect(TIER_META.vip.price).toContain('฿');
  });
});
