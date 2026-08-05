import { describe, it, expect } from 'vitest';
import { isProEntitlement, withTimeout } from './iap';

// The identifier lives in a dashboard, typed by hand. A mismatch charges the
// customer and grants nothing, silently — so the matcher is deliberately loose,
// and this pins how loose.
describe('isProEntitlement', () => {
  it('accepts the spellings a human actually types', () => {
    for (const id of ['pro', 'Pro', 'PRO', 'ROUTTE Pro', 'routte pro', 'routte_pro', 'Routte-Pro', '  pro  '])
      expect(isProEntitlement(id), id).toBe(true);
  });

  it('still refuses anything that is not the Pro entitlement', () => {
    for (const id of ['', 'vip', 'nomad', 'pro_plus', 'proximity', 'routte', 'no-pro'])
      expect(isProEntitlement(id), id).toBe(false);
  });
});

describe('withTimeout', () => {
  it('passes a value through when the promise settles in time', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 1000)).resolves.toBe('ok');
  });

  it('rejects when the store never answers', async () => {
    // The failure this exists for: a promise that neither resolves nor rejects.
    await expect(withTimeout(new Promise(() => {}), 20)).rejects.toThrow(/timed out/);
  });

  it('keeps the original error rather than masking it with a timeout', async () => {
    await expect(withTimeout(Promise.reject(new Error('declined')), 1000)).rejects.toThrow('declined');
  });
});
