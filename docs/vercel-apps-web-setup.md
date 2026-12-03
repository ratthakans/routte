# Vercel setup for `apps/web`, and moving routte.to onto it

The short, do-it-in-order version of [web-cutover.md](web-cutover.md). Once part A is done, part B takes about 10 minutes.
Nothing here happens by itself: creating the project, merging and moving the domain are the owner's actions.

## A0. First: check routte.to resolves to Vercel

- [ ] The domain is registered and renewing, and the apex, `www`, `app`, `admin` and `partner` have the DNS values each
      Vercel project shows under Settings → Domains.
- [ ] The mail records for the sending domain (`resend._domainkey`, `send`, `_dmarc`, and any MX for `hello@`) match what
      Resend and the mail provider show.
- [ ] Keep your own export of the working record list (not in this repository). It is what a rollback relies on.

```bash
dig +short NS routte.to
```

```bash
curl -sI https://routte.to/en/
```

Good: the nameservers are the ones you set (not a registrar parking page), and the second command returns `server: Vercel`.
Resolvers may keep the old answer for up to an hour. **Do not start part B until this is true.**

## A1. Merge the code

`apps/web` is not on the trunk (`passport-phase1`) yet, and Vercel imports from there. The stack is
#42 → #43 → #44 → #45 → #47 → #48 → #52 → #54 → #65 → #69 → #71 → #74 → #78 → the redeem-flow PR, each based on the one before.
The redeem flow calls `pass_redeem(p_token, p_stop_id)`: that function must be live before the site is.
The simplest way in: change the base of the top PR to `passport-phase1`, merge it with a merge commit, close the others.
Merging redeploys the existing Vercel projects (as every trunk merge does) but does not put the new site anywhere.

## A2. Create the project

Vercel → team **Ratthakans** → Add New → Project → import `ratthakans/routte`.

| Setting | Value |
|---|---|
| Project name | `routte-web` |
| Framework preset | **Next.js** |
| Root Directory | **`apps/web`** |
| Include files outside the Root Directory | not needed (`apps/web` builds on its own) |
| Install command | default (`npm install`; there is a `package-lock.json`) |
| Build command | default (`next build`) |
| Output directory | default |
| Node.js version | **24.x**. `package.json` says `>=20.9`, which overrides this setting and picks the newest major |
| Production branch | `passport-phase1` |
| Domains | none yet |

Checked locally from a clean copy of `apps/web` alone: `npm ci && npm run build` passes on Node 20.20 and 24.23.
Root `vercel.json` is not read by this project; redirects and headers are in `apps/web/next.config.ts`.

Optional, to skip builds when nothing in the site changed (Settings → Git → Ignored Build Step):
`git diff --quiet $VERCEL_GIT_PREVIOUS_SHA $VERCEL_GIT_COMMIT_SHA -- ./`

## A3. Environment variables

All are read at **build time** (`NEXT_PUBLIC_*`): after changing one, redeploy.

| Name | Environments | Where to get it | At cutover |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Production, Preview | Same value as `VITE_SUPABASE_URL` on `routte-app` (or Supabase → Project Settings → API) | **required** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production, Preview | Same value as `VITE_SUPABASE_PUBLISHABLE_KEY` on `routte-app`. The public key only, never the service-role key | **required** |
| `NEXT_PUBLIC_PASS_SLUGS` | Production, Preview | Comma-separated live route slugs from admin. Only a fallback if `pass_routes_public()` fails | optional |
| `NEXT_PUBLIC_APP_LIVE` | none | `on` once app 2.0 is in the App Store (banner, "Get the app", "Open in app") | leave unset |
| `NEXT_PUBLIC_RESEND_LINK` | none | `on` to show "send my link again" (`pass_resend_link`) | leave unset until decided |
| `NEXT_PUBLIC_AI_PRODUCT` | none | `on` restores the AI route CTAs and links (cut for the pilot) | leave unset |
| `NEXT_PUBLIC_OTA_HANDOFF` | none | `on` to open `/<lang>/pass/redeem-voucher` | leave unset |
| `NEXT_PUBLIC_OPERATOR_KIND` | Production | `individual` (default) or `company` | only if a company |
| `NEXT_PUBLIC_OPERATOR_NAME` | Production | The owner: trading name (individual) or legal name (company) | **required to sell** |
| `NEXT_PUBLIC_OPERATOR_ADDRESS` | Production | The owner: registered business address | **required to sell** |
| `NEXT_PUBLIC_OPERATOR_COMMERCIAL_REG_NO` | Production | The commercial registration certificate (individual) | **required to sell** as an individual |
| `NEXT_PUBLIC_OPERATOR_TAX_ID` | Production | Company registration (company) | required to sell as a company |
| `NEXT_PUBLIC_OPERATOR_SUPPORT_EMAIL` | Production | A mailbox that works; default `hello@routte.to` (individual) | optional |
| `NEXT_PUBLIC_OPERATOR_DBD_NO` | Production | DBD Registered number | optional |
| `NEXT_PUBLIC_OPERATOR_DBD_MARK_URL` | Production | `https://` URL of the mark image DBD issues | optional |
| `NEXT_PUBLIC_CHECKOUT` | **Preview only, if at all** | `on` shows Buy before the operator variables are set, for Stripe test mode | never on Production |

The `NEXT_PUBLIC_OPERATOR_*` values are printed on the public site, but they are typed only into Vercel: this repository
is public, so never write them in a file, commit, PR or issue.

No secrets belong on this project. The Apple Team ID, bundle id and app scheme are constants in the code.
The Content-Security-Policy in `next.config.ts` names the Supabase host; change it there if the Supabase project changes.

Not on Vercel, but linked: the Supabase function secret `SITE_URL` decides the links in purchase emails and Stripe return
URLs (default `https://routte.to`). Leave it unset or `https://routte.to` in production. Pointing it at a preview for a
test affects every purchase while it is set, so set it back straight after.

## A4. Old app paths (code change still needed before part B)

`/demo`, `/r/:id` (shared routes), `/claim/:id`, `/pay-return` (the app's checkout return, set in
`create-checkout` and `create-card-setup-session`), `/auth`, `/auth/recovery`, `/home` and the other member paths listed
in root `vercel.json` are served by the React app on `routte-app`. **The new site answers 404 for them today.**
The decision on record is that `/demo`, `/r/:id` and `/claim/:id` stay in the React app.

Suggested: keep `app.routte.to` on `routte-app` (it is already attached there) and redirect those paths to it from
`apps/web/next.config.ts`, in its own PR:

```ts
{ source: '/:p(demo|pay-return|auth|onboarding|home|profile|passport|perks-map|communities|events|upgrade|preferences|concierge|walk|history|saved|explore|generating|route|route-map|active-trip|end-trip)', destination: 'https://app.routte.to/:p', permanent: false },
{ source: '/:p(auth|r|claim)/:rest', destination: 'https://app.routte.to/:p/:rest', permanent: false },
```

It is simpler than proxying the app under `routte.to` (no asset or CSP work), but the address changes: web sign-ins on
`routte.to` do not carry over, and `https://app.routte.to/**` must be in Supabase → Authentication → Redirect URLs.
If the address must not change, use the rewrite option in `web-cutover.md` step 2 instead.

PromptPay is on at launch: enable it in Stripe → Settings → Payment methods (Checkout offers what the account has
enabled; the code does not list methods). Check it appears on a test checkout.

## A5. Check the preview

Use the project's `*.vercel.app` URL and run part C against it (`H=https://<preview-host>`). Preview deployments may be
behind Vercel Authentication; if `curl` returns 401, test the production `*.vercel.app` URL instead.

---

## B. Move the domain (about 10 minutes)

Both projects are in the same team, so **no DNS change is needed**; Vercel only changes which project answers.

1. Check part A0 still holds, and that the latest `routte-web` production deployment is Ready.
2. `routte-web` → Settings → Domains → add `routte.to`. Vercel says it belongs to `routte-app`: confirm the **move**.
3. Same for `www.routte.to`. Keep it serving the site directly, as today (no redirect): the app claims
   `applinks:www.routte.to`, and Apple does not follow redirects when it fetches the association file.
4. Leave `app.routte.to` on `routte-app`, `admin.routte.to` on `routte-admin`, `partner.routte.to` on `routte-merchant`.
5. Run part C with `H=https://routte.to`.

If Vercel shows different DNS values for the new project, add them at the DNS host and keep the old ones noted.

### Rollback

1. `routte-app` → Settings → Domains → add `routte.to`, confirm the move back. Repeat for `www.routte.to`.
2. `curl -sI https://routte.to/en/` returns 200 from the old site.
3. Leave `routte-web` and its settings as they are, so the fix can be retried.

Roll back if wallet links fail, pages 5xx, or the wrong content is live. Wallet links already emailed use the same path
on both sites. Nothing in the database changes at cutover or rollback. Keep `routte-app` untouched for at least 14 days.

---

## C. Checks

Set the host first, in the same terminal:

```bash
H=https://routte.to
```

### App link files

```bash
curl -s -D - $H/.well-known/apple-app-site-association
```

Expect `200`, `content-type: application/json`, no `location` header, and this body:

```json
{"applinks":{"details":[{"appIDs":["MYNF6Z8PY6.to.routte.app"],"components":[{"/":"/pass/w/*"},{"/":"/th/pass/w/*"},{"/":"/en/pass/w/*"}]}]}}
```

Run it for `https://www.routte.to` too. Apple's cached copy (can lag by a day):

```bash
curl -s -D - https://app-site-association.cdn-apple.com/a/v1/routte.to
```

**`assetlinks.json` (Android) does not exist**, on the old site or the new one:
`$H/.well-known/assetlinks.json` returns 404 and that is expected while the app ships on iOS only. For Android App Links
it needs the package name (`to.routte.app` in the current Android project) and the SHA-256 fingerprint of the Play
signing certificate (Play Console → App integrity), served the same way as the Apple file: 200, `application/json`, no redirect.

### Smoke list

Pages and language redirects:

```bash
for p in / /th /en /en/privacy /en/terms /en/support /sitemap.xml /robots.txt /nope; do curl -s -o /dev/null -w "$p %{http_code} %{redirect_url}\n" $H$p; done
```

Expect `/` → 307 to `/en`, `/nope` → 404, everything else 200.

```bash
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -H 'Accept-Language: th' $H/pass/sample
```

Expect 307 to `/th/pass/sample`.

Wallet link headers (any token will do):

```bash
curl -s -D - -o /dev/null $H/pass/w/smoke-test
```

Expect `200`, `cache-control: private, no-store`, `x-robots-tag: noindex, nofollow`, `referrer-policy: no-referrer`.

In a private browser window:

- [ ] `/en/pass/<live slug>` and `/th/pass/<live slug>` show the live route. With no live route yet, use
      `/en/pass/sample?mock=1`, which must be labelled as a sample; `/en/pass/sample` without it must show "not found"
      (the response itself is 200).
- [ ] **Checkout is off** while the required `NEXT_PUBLIC_OPERATOR_*` variables are unset: a live route shows "Coming soon" with an email
      field and **no Buy button**. (`?mock=1` shows the sample flow with Buy; it charges nothing.)
- [ ] Open `/en?ref=smoke-test`, then in the console `localStorage.getItem('routte_pass_ref')` contains `smoke-test`.
      Open `/en?ref=other`: it still says `smoke-test` (first touch wins for 30 days).
- [ ] `/pass/w/smoke-test` shows the "pass not found" page, not an error.
- [ ] With a real pass (after checkout opens): the emailed link opens the wallet, shows the 8-character pass ref, and on
      an iPhone with the app installed it opens the app. Redeeming a stop ("I'm with staff" → slide) shows the proof
      screen with a running clock. With `?mock=1` the same flow runs on sample data.
- [ ] `/launch?t=anything` renders (old ticket emails point there).
- [ ] After A4: `/r/<a shared route id>`, `/pay-return?status=ok` and `/auth/recovery` land in the React app.
- [ ] `admin.routte.to` and `partner.routte.to` still load.
- [ ] Vercel → `routte-web` → Logs: no run of 404s or 500s in the first hour.
