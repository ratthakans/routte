import '@/app/globals.css';
import '@/web/web.css';
import NotFound from '@/views/NotFound';
import NotFoundShell from '@/web/NotFoundShell';

// A real 404 (HTTP 404) for any URL the site doesn't have. Not under /[lang], so it carries its own <html>.
export default function GlobalNotFound() {
  return (
    <html lang="en" className="dark">
      <head><link rel="stylesheet" href="/fonts.css" /><meta name="robots" content="noindex" /></head>
      <body><NotFoundShell><NotFound /></NotFoundShell></body>
    </html>
  );
}
