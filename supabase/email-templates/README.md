# Auth email templates

The emails Supabase sends on sign-up, sign-in and password reset. They ship
Supabase's plain default until these are pasted in — which is what a member saw
first, before ever opening the app.

## Installing

There is no CLI on the build machine, so these are **pasted into the dashboard**:

**Supabase → Authentication → Emails → Templates**, then per template switch to
the source/HTML view and replace the whole body.

| File | Template in the dashboard | Suggested subject |
|---|---|---|
| `confirm-signup.html` | Confirm signup | `Confirm your email — ROUTTE` |
| `magic-link.html` | Magic Link | `Your ROUTTE sign-in link` |
| `reset-password.html` | Reset Password | `Reset your ROUTTE password` |
| `change-email.html` | Change Email Address | `Confirm your new email — ROUTTE` |

The copies here are the source of truth: edit the file, then paste it over.
Nothing syncs on its own, so a change made only in the dashboard is a change
that will be silently reverted by the next paste.

## Constraints these are written to

- **Tables and inline styles only.** Outlook has no flexbox, no grid, and drops
  most of a `<style>` block. Every rule that matters is on the element.
- **The button is a `<td bgcolor>` with an `<a>` filling it,** not a styled
  `<a>` alone — Outlook ignores background and border-radius on an anchor, and
  would render an unstyled blue link on the one element that has to be clicked.
- **`background-image` is a gradient over a flat `bgcolor`.** Clients that drop
  the gradient still get brand orange rather than a transparent button.
- **No images at all.** The mark is live text. Inboxes block remote images by
  default, so a logo served from routte.to is a logo most readers never see —
  and it made the whole email open on an empty grey rectangle.
- **A preheader block sits first in the body** — the grey line the inbox shows
  beside the subject. Without it the client grabs whatever text comes first,
  which is why the default read "We received a request to reset your password"
  twice over.
- **Dark by design**, and declared with `color-scheme` so clients tint their own
  chrome to match instead of inverting the card.

## Template variables

Supabase substitutes these server-side (Go templates):

- `{{ .ConfirmationURL }}` — the action link
- `{{ .Email }}` — the recipient
- `{{ .NewEmail }}` — change-email only, the address being moved to
- `{{ .Token }}` / `{{ .TokenHash }}` — the 6-digit code, if you ever offer one
- `{{ .SiteURL }}` / `{{ .RedirectTo }}`

A misspelled variable renders as empty text, not an error. Send yourself a real
email after editing rather than trusting the dashboard preview.
