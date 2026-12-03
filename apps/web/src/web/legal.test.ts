import { describe, it, expect } from 'vitest';
import en from '../i18n/web/en.json';
import th from '../i18n/web/th.json';
import { sellerSentence } from './operator';

const all = { en, th } as const;

describe('pass legal copy', () => {
  for (const l of ['en', 'th'] as const) {
    const legal = all[l].legal;
    it(`${l}: terms cover refunds and closed venues with anchors the sales page links to`, () => {
      const ids = legal.terms.blocks.map((b: { id?: string }) => b.id);
      expect(ids).toContain('refunds');
      expect(ids).toContain('closed');
    });
    it(`${l}: no leftovers from the app-era text`, () => {
      const s = JSON.stringify(legal);
      expect(s).not.toMatch(/Delete account|scan-to-pay|Passport|ลบบัญชี|Pro\b/);
      expect(s).not.toMatch(/ใบกำกับภาษี|tax invoice/i);
    });
    it(`${l}: terms and privacy name the seller through the token, not a hard-coded name`, () => {
      expect(JSON.stringify(legal.terms)).toContain('{{seller}}');
      expect(JSON.stringify(legal.privacy)).toContain('{{seller}}');
    });
  }
  it('the seller is just the brand until the operator is filled in', () => {
    expect(sellerSentence('en')).toBe('Routte');
    expect(sellerSentence('th')).toBe('Routte');
  });
});
