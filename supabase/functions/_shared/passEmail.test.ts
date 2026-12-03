// Run: npx deno@2.5.6 test --no-lock supabase/functions/_shared/passEmail.test.ts
import { passEmailHtml, passLinks, resendEmailHtml } from './passEmail.ts';

const ok = (c: boolean, msg: string) => { if (!c) throw new Error(msg); };

Deno.test('links carry both https and the routte:// scheme, token encoded', () => {
  const l = passLinks('https://routte.to/', 'a b/c');
  ok(l.https === 'https://routte.to/pass/w/a%20b%2Fc', `https: ${l.https}`);
  ok(l.app === 'routte://pass/w/a%20b%2Fc', `app: ${l.app}`);
});

Deno.test('purchase email has both links in Thai and English', () => {
  const links = passLinks('https://routte.to', 'tok');
  for (const loc of ['th', 'en'] as const) {
    const h = passEmailHtml(loc, 'Old Town', links);
    ok(h.includes(links.https) && h.includes(links.app), `${loc} lacks a link`);
  }
});

Deno.test('titles are escaped', () => {
  const h = passEmailHtml('en', '<script>x</script>', passLinks('https://routte.to', 't'));
  ok(!h.includes('<script>'), 'title not escaped');
});

Deno.test('resend email lists every pass with both links and no raw html from titles', () => {
  const mk = (n: string) => ({ title_th: n, title_en: n, expires_at: '2027-01-31T00:00:00Z', links: passLinks('https://routte.to', n) });
  const { subject, html } = resendEmailHtml('en', [mk('One'), mk('<b>Two</b>')]);
  ok(subject.length > 0, 'subject');
  ok(html.includes('pass/w/One') && html.includes('routte://pass/w/One'), 'first pass links');
  ok(html.includes('valid until 2027-01-31'), 'expiry shown');
  ok(!html.includes('<b>Two</b>'), 'title html escaped');
});
