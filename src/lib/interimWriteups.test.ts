import { describe, it, expect } from 'vitest';
import { chunk, writeupLang, cleanWriteup } from './interimWriteups';

describe('interim writeups', () => {
  it('chunks .in() lists to at most 100 ids', () => {
    const parts = chunk(Array.from({ length: 250 }, (_, i) => String(i)));
    expect(parts.map((p) => p.length)).toEqual([100, 100, 50]);
  });
  it('maps the UI language to a writeup language', () => {
    expect(writeupLang('th')).toBe('th');
    expect(writeupLang('th-TH')).toBe('th');
    expect(writeupLang('en')).toBe('en');
    expect(writeupLang(undefined)).toBe('en');
  });
  it('keeps highlights only — never the interim description or activity', () => {
    const w = cleanWriteup({ description: 'A 15th-century chedi.', activity: 'Walk the moat.', highlights: [' ruined chedi ', '', 3] });
    expect(w).toEqual({ highlights: ['ruined chedi'] });
    expect(JSON.stringify(w)).not.toContain('chedi.');
    expect(cleanWriteup({ description: 'Prose only.', highlights: [] })).toBeNull();
  });
});
