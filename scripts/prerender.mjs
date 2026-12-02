// Prerender the public site into dist/. Run after the two web builds (see package.json "build:web").
// For every route × language it writes dist/<lang>/<path>/index.html; it also writes
// dist/404.html (served by Vercel with status 404) and dist/sitemap.xml.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
const dist = path.join(root, 'dist');
const SITE = 'https://routte.to';

const { render, WEB_ROUTES, LANGS, concretePaths } = await import(pathToFileURL(path.join(root, 'dist-ssr/entry-server.mjs')).href);
const template = fs.readFileSync(path.join(dist, 'web.html'), 'utf8');

const esc = (s) => s.replace(/</g, '\\u003c');
const write = (file, body) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, body); };

const manifest = JSON.parse(fs.readFileSync(path.join(dist, '.vite/manifest.json'), 'utf8'));
// The page's own chunk (and the shared chunks it statically imports), so the browser fetches them
// in parallel with the entry instead of after it has run.
function preloadsFor(src) {
  const seen = new Set(); const out = [];
  const walk = (key) => {
    const c = manifest[key]; if (!c || seen.has(key)) return; seen.add(key);
    out.push(`<link rel="modulepreload" crossorigin href="/${c.file}">`);
    (c.imports ?? []).forEach(walk);
  };
  if (!manifest[src]) throw new Error(`manifest has no chunk for ${src}`);
  walk(src);
  return out.join('\n    ');
}
// the entry already loads its own static imports; skip those to avoid duplicate preloads
const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry);
const entryFiles = new Set([manifest[entryKey].file, ...(manifest[entryKey].imports ?? []).map((k) => manifest[k].file)]);

function page({ lang, base, rendered, src }) {
  const preload = src ? preloadsFor(src).split('\n').filter((l) => !entryFiles.has(l.match(/href="\/([^"]+)"/)?.[1])).join('\n') : '';
  return template
    .replace('<html lang="en"', `<html lang="${lang}"`)
    .replace('<!--app-head-->', `${rendered.head}\n    ${preload}`)
    .replace('<!--app-base-->', base)
    .replace('<!--app-html-->', rendered.html)
    .replace('<!--app-i18n-->', esc(JSON.stringify(rendered.strings)));
}

let count = 0;
const urls = []; // sitemap entries
for (const r of WEB_ROUTES) {
  for (const p of concretePaths(r)) {
    const alts = r.langs.map((l) => ({ lang: l, loc: `${SITE}/${l}${p === '/' ? '/' : p}` }));
    for (const lang of r.langs) {
      const rendered = await render(lang, p, `/${lang}`);
      if (rendered.status !== 200) throw new Error(`prerender ${lang}${p}: no route matched`);
      write(path.join(dist, lang, p === '/' ? '' : p, 'index.html'), page({ lang, base: `/${lang}`, rendered, src: r.src }));
      count++;
    }
    if (r.index) for (const a of alts) urls.push({ ...a, alts, route: r });
  }
}

// 404 — Vercel serves dist/404.html with status 404 for any URL no file or rewrite matches.
{
  const rendered = await render('en', '/__404__', '');
  write(path.join(dist, '404.html'), page({ lang: 'en', base: '', rendered }));
  count++;
}

// Sitemap generated from the route list: every indexable page in every language, with hreflang alternates.
const lastmod = new Date().toISOString().slice(0, 10);
const xml = ['<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ...urls.map((u) => [
    '  <url>', `    <loc>${u.loc}</loc>`, `    <lastmod>${lastmod}</lastmod>`,
    `    <changefreq>${u.route.changefreq}</changefreq>`, `    <priority>${u.route.priority.toFixed(1)}</priority>`,
    ...u.alts.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.lang}" href="${a.loc}"/>`),
    '  </url>'].join('\n')),
  '</urlset>', ''].join('\n');
write(path.join(dist, 'sitemap.xml'), xml);

fs.rmSync(path.join(dist, 'web.html'));
console.log(`prerendered ${count} pages + 404.html, sitemap with ${urls.length} urls`);
