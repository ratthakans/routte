import { describe, it, expect } from 'vitest';
import { chunk, writeupLang } from './interimWriteups';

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
});
