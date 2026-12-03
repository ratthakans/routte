import '@/app/globals.css';
import NotFound from '@/views/NotFound';
import WebShell from '@/web/WebShell';

// A real 404 (HTTP 404) for any URL the site doesn't have. Not under /[lang], so it carries its own <html>.
export default function GlobalNotFound() {
  return (
    <html lang="en" className="dark">
      <head><link rel="stylesheet" href="/fonts.css" /><meta name="robots" content="noindex" /></head>
      <body><WebShell lang="en" route="notfound"><NotFound /></WebShell></body>
    </html>
  );
}
