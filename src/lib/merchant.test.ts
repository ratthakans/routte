import { describe, it, expect } from 'vitest';
import { parseToken, reasonText } from './merchant';
import i18n from '@/i18n';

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

describe('reasonText', () => {
  it('maps every server reason to staff text in both languages, never a raw code', async () => {
    const codes = ['expired_or_used', 'no_deal_for_badges', 'limit_reached', 'monthly_limit',
      'not_your_venue', 'rate_limited', 'already_confirmed', 'no_card'];
    for (const lng of ['th', 'en']) {
      await i18n.changeLanguage(lng);
      for (const code of codes) {
        const text = reasonText(i18n.t.bind(i18n), code);
        expect(text).toBeTruthy();
        expect(text).not.toContain('merchant.scan.reason');
      }
    }
    expect(reasonText(i18n.t.bind(i18n), 'something_new')).toBeNull();
  });
});
