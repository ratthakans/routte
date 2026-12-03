// Build-time switches (NEXT_PUBLIC_*). All off by default.

/** The Flutter app 2.0 is in the store: only then do the Smart App Banner, "Get the app" links and "Open in app" appear. */
export const APP_LIVE = process.env.NEXT_PUBLIC_APP_LIVE === 'on';

/** pass_resend_link(p_email) is deployed: only then does the "send my link again" form show. */
export const RESEND_LINK = process.env.NEXT_PUBLIC_RESEND_LINK === 'on';
