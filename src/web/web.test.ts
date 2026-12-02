import { describe, it, expect, beforeAll } from 'vitest';
import { HelmetProvider } from 'react-helmet-async';
import fs from 'node:fs';
import path from 'node:path';
import { render } from './entry-server';
import { WEB_ROUTES, concretePaths } from './routes';

const root = path.resolve(__dirname, '../..');
const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const app = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');

// vercel.json sources use path-to-regexp; turn the simple shapes we use into regexes.
const toRegex = (src: string) => new RegExp('^' + src.replace(/:\w+\(([^)]*)\)/g, '($1)').replace(/:\w+/g, '[^/]+') + '$');
const memberRewrites = vercel.rewrites.filter((r: { missing?: unknown }) => r.missing).map((r: { source: string }) => toRegex(r.source));
const redirectSources = vercel.redirects.map((r: { source: string }) => toRegex(r.source));

describe('route table', () => {
  it('has unique ids and paths', () => {
    expect(new Set(WEB_ROUTES.map((r) => r.id)).size).toBe(WEB_ROUTES.length);
    expect(new Set(WEB_ROUTES.map((r) => r.path)).size).toBe(WEB_ROUTES.length);
  });
  it('expands the pass template from its slug list', () => {
    const pass = WEB_ROUTES.find((r) => r.id === 'pass')!;
    expect(concretePaths(pass)).toEqual(['/pass/phuket-old-town-slow']);
  });
});

describe('vercel.json keeps every path that works today', () => {
  // Every <Route path> in the member app must either still be rewritten to the SPA or be a
  // public page that is prerendered and redirected from its old, unprefixed URL.
  const appPaths = [...app.matchAll(/<Route path="(\/[^"*]*)"/g)].map((m) => m[1]).filter((p) => p !== '/');
  const publicPaths = new Set(WEB_ROUTES.map((r) => r.path));
  for (const p of appPaths) {
    it(`${p}`, () => {
      const sample = p.replace(/:\w+/g, 'x');
      const rewritten = memberRewrites.some((re: RegExp) => re.test(sample));
      const redirected = redirectSources.some((re: RegExp) => re.test(sample));
      expect(rewritten || redirected || publicPaths.has(p), `${p} is neither rewritten to the app nor redirected to a prerendered page`).toBe(true);
    });
  }
  it('lets unknown URLs 404 instead of rewriting them (member hosts excepted)', () => {
    expect(memberRewrites.some((re: RegExp) => re.test('/definitely-not-a-page'))).toBe(false);
  });
});

describe('prerender', () => {
  // jsdom has a DOM, so Helmet would write to it; in the real prerender (Node) it collects tags instead.
  beforeAll(() => { (HelmetProvider as unknown as { canUseDOM: boolean }).canUseDOM = false; });
  it('renders the Thai launch notice with canonical, hreflang and only the strings it uses', async () => {
    const r = await render('th', '/launch', '/th');
    expect(r.status).toBe(200);
    expect(r.html).toContain('ยกเลิก');
    expect(r.head).toContain('href="https://routte.to/th/launch"');
    expect(r.head).toContain('hrefLang="en"');
    expect(r.head).toContain('hrefLang="x-default"');
    expect(Object.keys(r.strings)).toContain('launch');
    expect(Object.keys(r.strings)).not.toContain('passport'); // member-app strings stay out
  });
  it('gives an unknown path a 404 status', async () => {
    expect((await render('en', '/nope', '')).status).toBe(404);
  });
  it('does not put a noindex page in alternates', async () => {
    const r = await render('en', '/pass/phuket-old-town-slow', '/en');
    expect(r.head).toContain('noindex');
    expect(r.head).not.toContain('hrefLang');
  });
});
