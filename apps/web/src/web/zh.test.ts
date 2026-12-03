import { describe, expect, it } from 'vitest';
import en from '../i18n/locales/en.json';
import webEn from '../i18n/web/en.json';
import zh from '../i18n/web/zh.json';
import { merge } from './mergeLocales';

const EN = merge(en, webEn) as Record<string, unknown>;
const get = (o: unknown, path: string) => path.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const leaves = (o: unknown, base: string): string[] => (o && typeof o === 'object' && !Array.isArray(o) ? Object.entries(o).flatMap(([k, v]) => leaves(v, `${base}.${k}`)) : [base]);
const vars = (s: string) => [...s.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort();

describe('Chinese pass strings', () => {
  it('are marked as machine-drafted for review', () => {
    expect(zh._meta.status).toMatch(/MACHINE-DRAFTED/);
  });
  // Everything the pass pages show must exist in zh (a missing key would silently show English).
  const keys = ['pass', 'win', 'operator', 'faq', 'ota'].flatMap((g) => leaves(EN[g], g)).concat(leaves(get(EN, 'shared.redeem'), 'shared.redeem'));
  it('cover every pass string', () => {
    const missing = keys.filter((k) => get(zh, k) === undefined && !['pass.sales.legalNote'].includes(k));
    expect(missing).toEqual([]);
  });
  it('keep the same placeholders as English', () => {
    const bad = keys.filter((k) => typeof get(EN, k) === 'string' && typeof get(zh, k) === 'string' && vars(get(EN, k) as string).join() !== vars(get(zh, k) as string).join());
    expect(bad).toEqual([]);
  });
});
