import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { WEB_ROUTES } from './routes';
import groups from '../i18n/route-groups.json';

const appDir = path.resolve(__dirname, '../app/[lang]');

describe('route table', () => {
  it('has a page folder for every route', () => {
    for (const r of WEB_ROUTES) expect(fs.existsSync(path.join(appDir, r.path.replace(/^\//, ''), 'page.tsx')), r.id).toBe(true);
  });
  it('has locale groups for every route', () => {
    for (const r of WEB_ROUTES) expect((groups as Record<string, string[]>)[r.id], r.id).toBeDefined();
  });
});

describe('locales', () => {
  // Until the cutover the app and the website each carry the strings; they must not drift.
  for (const l of ['en', 'th']) {
    it(`${l}.json matches the app's copy`, () => {
      const here = path.resolve(__dirname, `../i18n/locales/${l}.json`);
      const app = path.resolve(__dirname, `../../../../src/i18n/locales/${l}.json`);
      if (!fs.existsSync(app)) return; // building the app alone (e.g. after the cutover)
      expect(JSON.parse(fs.readFileSync(here, 'utf8'))).toEqual(JSON.parse(fs.readFileSync(app, 'utf8')));
    });
  }
});
