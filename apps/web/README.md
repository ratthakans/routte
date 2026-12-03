# routte.to on Next.js (`apps/web`)

The public site (landing, legal, SEO pages, /data, /launch, the pass pages) as a Next.js App Router app.
It replaces the Vite prerender in `src/web` at the domain cutover (`docs/web-cutover.md`); until then both exist and
the Vite site stays the live one.

```bash
cd apps/web
npm install
npm run dev        # http://localhost:3100
npm run build && npm start
```
Use Node 20+. Vercel: a separate project, Root Directory `apps/web`, framework Next.js.

## How it is built
- `src/app/[lang]/…` — one folder per page, statically generated for `/th` and `/en` (`generateStaticParams`, `dynamicParams=false`).
  `src/app/global-not-found.tsx` is the real 404. `sitemap.ts` / `robots.ts` come from `src/web/routes.ts`.
- `src/views/**` are the Vite site's pages, copied with `'use client'`. They still say `<Link to="/privacy">`:
  `src/compat/react-router-dom.tsx` maps that to `/<lang>/privacy`, so the markup (and the look) is unchanged.
- `src/components/seo/PageMeta.tsx` renders `<title>/<meta>/<link>` with React 19 hoisting (canonical, hreflang, og).
- Strings: `src/i18n/locales/*.json` (a copy of the app's) and `src/i18n/route-groups.json` — which top-level groups each
  page needs. `WebShell` sends only those, in the page's language. When a page starts using a new group, add it there.
- Language redirects (`/`, old URLs) live in `next.config.ts` (`redirects()`), the same rules as the Vite site's `vercel.json`.
- Thai is never letter-spaced (`web.css`, `ThaiSafe`).

## Environment
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (same project as the app). Without them the pages still render;
the First 300 counter, ticket lookup and /data form simply don't reach a backend.
