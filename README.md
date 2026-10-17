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

# iOS builds only. Without it the app hides every purchase affordance rather
# than showing a button that cannot transact.
VITE_REVENUECAT_IOS_KEY=appl_<public sdk key>
```

All three are public — Vite inlines them into every bundle that ships to the
browser, and RevenueCat's *public* SDK key is designed for that. Every other
secret (Stripe, Anthropic, Google Maps, APNs, Resend, the RevenueCat webhook
secret, the service role key) belongs to the Supabase edge functions and is
never read by this codebase directly.

## Payments

The web sells subscriptions through Stripe. iOS sells the same subscriptions
through In-App Purchase, because guideline 3.1.1 requires it of any app that
*grants* a paid tier — hiding the paywall is not an alternative, and two builds
were rejected proving it.

Both paths converge on one row in `user_subscriptions`, distinguished only by
its `provider` column, so everything downstream is payment-agnostic. Only a
webhook ever writes that row: `stripe-webhook` or `revenuecat-webhook`. What
the client believes it owns grants nothing.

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

Every Claude call defaults to Haiku. Anything that names no model inherited an
Opus-tier default until 2026-08, which billed roughly five times the rate on the
two calls a member can trigger repeatedly. Two secrets override it, neither set
by default:

- `ANTHROPIC_CONCIERGE_MODEL` — the concierge alone. It is the only AI surface a
  member talks to directly, so it is the one worth paying more for.
- `ANTHROPIC_MODEL` — everything else, route generation included. Route
  generation names Haiku explicitly per call, so raising this does not touch it.

### Deploying the functions

The CLI is not installed globally but `npx supabase` works, and this checkout
is already linked to the project (`supabase/.temp/project-ref`). One browser
login, once, then deploys are a single command:

```bash
npx supabase login                                    # opens a browser, one time
npx supabase functions deploy generate-route concierge suggest-vibes structure-story --use-api
```

`structure-story` is new (venues' "Help me shape it"); the other three carry
the experience-network engine — stop counts, Walk Mode, stories, live signals
and the "why" line. Until they are deployed the apps still work, but Walk Mode
gets a full six-stop day instead of an hour on foot.

`--use-api` bundles server-side, so Docker is not needed. Name the functions
explicitly — a bare `deploy` pushes all 32, and `--prune` deletes any function
that exists on the project but not in this checkout. Neither is what you want
for a routine change.

### Applying a migration

`supabase/migrations/20260923120000_experience_network.sql` (Experience Object
columns, story review, live signals, merchant stats, Routte 100 sign-ups) has
to be applied before any of those features switch on. Every screen reads it
defensively and says "switches on at launch" until then. Either:

```bash
# see the warning below — use db query, not db push
```

Apply it as described below, or paste the file into the dashboard's SQL editor and run it once. It is
written to be re-runnable (`if not exists`, `drop … if exists`).

**Do not use `db push` on this project.** About fifty migrations from
June–August were applied through the dashboard and never recorded in
`supabase_migrations.schema_migrations`, so `db push` would try to run them
all again on the live database. Apply one file at a time instead, inside a
transaction, then record it:

```bash
{ echo 'begin;'; cat supabase/migrations/<file>.sql; echo 'commit;'; } > /tmp/apply.sql
npx supabase db query --linked -f /tmp/apply.sql
npx supabase db query --linked "insert into supabase_migrations.schema_migrations (version, name) values ('<version>', '<name>')"
```

`npx supabase migration list` shows which files the server has on record.

### Curating a city (`curate-city`)

`curate-city` turns a city's OSM candidates into Routte's own real places: it
picks the best-scored ones by category quota, matches each to Google Places
(within 150 m, similar name), keeps those that are open with rating ≥ 4.0 from
≥ 15 reviews and a photo, writes a facts-only interim note in Thai and English
(`poi_writeups.source = 'interim'`, replaced by the engine once a local's story
exists), and activates them. Progress is on each row
(`source_data->'curate'->>'status'`), so it can be re-run at any time.

Chiang Mai's First 300: `scripts/curate-chiang-mai.sh` applies migration
`20261017090000_cm_catalogue_and_speed`, which schedules the temporary cron
`curate-chiang-mai` (every minute, 10 places a run, removes itself when done),
and deploys `curate-city`, `generate-route` and `discover-pois`. Cost: at most
2 Google Text Search calls per place tried and one Haiku call per place
activated (capped at the target); counters in `curate_runs.stats`.

### The free allowance

`FREE_MONTHLY_ROUTES` caps AI route generation for members on the free tier. It
defaults to **10**, which is the number the product promises on the plan screen
(`upgrade.features.free1`), on the pricing pages and in `my_routte_allowance()`
— the copy, the counter and this default have to agree.

It defaulted to 30 until 2026-08. An environment that never set the secret was
therefore handing out ten times the allowance advertised then (3): the paywall
almost never fired, and each free member cost ten times as much in Claude and
Places calls as the pricing assumed. If you change it, change the copy and the
counter with it.

## Stack

Vite, React, TypeScript, Tailwind, shadcn/ui, framer-motion, TanStack Query,
i18next, Capacitor, Supabase.
