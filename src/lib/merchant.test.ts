import { describe, it, expect } from 'vitest';
import { parseToken, REASON_TEXT } from './merchant';

describe('parseToken', () => {
  const uuid = '3f9a1c2e-8b4d-4e6a-9c1f-0a2b3c4d5e6f';

  it('extracts the token uuid from the QR payload', () => {
    expect(parseToken(`routte:redeem:${uuid}`)).toBe(uuid);
  });

  it('tolerates surrounding whitespace', () => {
    expect(parseToken(`  routte:redeem:${uuid}\n`)).toBe(uuid);
  });

  it('accepts a bare uuid', () => {
    expect(parseToken(uuid)).toBe(uuid);
  });

  it('returns null for a non-Routte code', () => {
    expect(parseToken('https://example.com/hello')).toBeNull();
    expect(parseToken('not-a-uuid')).toBeNull();
    expect(parseToken('')).toBeNull();
  });
});

describe('REASON_TEXT', () => {
  it('maps every server reason to a human message', () => {
    for (const key of ['expired_or_used', 'no_deal_for_badges', 'limit_reached',
      'not_your_venue', 'rate_limited', 'already_confirmed']) {
      expect(REASON_TEXT[key]).toBeTruthy();
    }
  });
});
