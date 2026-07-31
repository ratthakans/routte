# Routte

An AI day planner for Thailand: hand-picked, verified-open stops woven into one
route, with a member perk waiting at each one. One codebase ships five surfaces —
three web apps and two native apps.

| Surface | Entry | Build | Deployed to |
| --- | --- | --- | --- |
| Member app | `index.html` | `npm run build` → `dist/` | routte.to, app.routte.to |
| Merchant portal | `merchant.html` | `npm run build:merchant` → `dist-merchant/` | partner.routte.to |
| Admin back-office | `admin.html` | `npm run build:admin` → `dist-admin/` | admin.routte.to |
| iOS — Routte | Capacitor over `dist/` | `ios/` | App Store (`to.routte.app`) |
| iOS — Routte Merchant | Capacitor over `dist-merchant/` | `ios-merchant/` | App Store (`to.routte.merchant`) |

An Android project for the member app lives in `android/`.

## Branches

**Work on `passport-phase1`.** It is the trunk. The repository's default branch
is still `capacitor-app`, which is over a hundred commits behind — a fresh clone
lands on stale code, so check out `passport-phase1` before doing anything.

## Requirements

Node 20 or newer (CI runs 20, Vercel builds on 24) and npm. Xcode is needed only
for the iOS apps.

## Setup

```sh
git clone git@github.com:ratthakans/routte.git
cd routte
git checkout passport-phase1
npm install
```

Create a `.env` (git-ignored) with the two build-time variables:

```sh
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

Both are public — Vite inlines them into every bundle that ships to the browser.
Every other secret (Stripe, Anthropic, Google Maps, APNs, Resend, the service
role key) belongs to the Supabase edge functions and is never read by this
codebase directly.

## Develop

```sh
npm run dev                                    # member app, port 8080
npx vite --config vite.admin.config.ts         # admin
npx vite --config vite.merchant.config.ts      # merchant
```

The member web build is app-walled: in a browser only the marketing and legal
pages are reachable and everything else shows the download wall. Append
`?preview` to any URL to unlock the full app for that browser — it stores
`routte_web_preview` in localStorage, so it survives later visits. Clear that key
to revoke.

## Check

```sh
npm test                       # vitest
npx tsc -p tsconfig.app.json --noEmit
```

CI runs exactly these two on every push and pull request. `npm run lint` also
exists but currently reports a few hundred pre-existing problems, so it is not a
gate — treat it as a backlog rather than a signal about your change.

## Deploy

Three Vercel projects build from this one repository, each with its own build
command and output directory (set in project settings, not in `vercel.json`):
`routte-app`, `routte-merchant`, `routte-admin`. Pushing to the production branch
deploys all three; `vercel --prod` from the repository root does the same by hand.

To check a settings change without touching production, `vercel build --yes`
runs the project's real build locally and writes `.vercel/output`.

## Mobile

```sh
npm run ios                    # build + sync + open Xcode (member)
npm run sync:merchant-ios      # build + copy web assets into ios-merchant
npm run android
```

Both apps are iPhone-only (`TARGETED_DEVICE_FAMILY = 1`) and portrait-only. Note
that an iPhone-only app still runs on iPad in compatibility mode, and App Review
tests it there — iPad layout problems have to be fixed as layout, never by
dropping device support.

`android/app/google-services.json` is git-ignored; pull it from Firebase before
building Android.

## Backend

Supabase holds the database, auth, and ~30 edge functions under
`supabase/functions/` — route generation, the concierge, POI discovery and
enrichment, Stripe checkout and Connect payouts, the POS charge lifecycle, push,
and email. Schema changes live in `supabase/migrations/`.

## Stack

Vite, React, TypeScript, Tailwind, shadcn/ui, framer-motion, TanStack Query,
i18next, Capacitor, Supabase.
