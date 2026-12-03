// The wallet email: one place builds the links so the purchase email and "resend my link" agree.
// Every email carries BOTH the https link (works everywhere, and opens the app through Universal
// Links when it is installed) and the routte:// link (opens the app directly).
export interface PassLinks { https: string; app: string }

export const passLinks = (site: string, token: string): PassLinks => {
  const base = site.replace(/\/$/, '');
  const t = encodeURIComponent(token);
  return { https: `${base}/pass/w/${t}`, app: `routte://pass/w/${t}` };
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const passEmailHtml = (locale: 'th' | 'en', title: string, links: PassLinks): string => {
  const t = esc(title);
  return locale === 'th'
    ? `<p>ขอบคุณที่ซื้อ ${t}</p><p><a href="${links.https}">เปิดบัตรเส้นทางของคุณ</a></p>` +
      `<p>มีแอป Routte แล้ว? <a href="${links.app}">เปิดในแอป</a></p>` +
      `<p>เก็บอีเมลนี้ไว้ ลิงก์นี้คือบัตรของคุณ อย่าส่งต่อให้คนอื่น</p>`
    : `<p>Thanks for buying ${t}.</p><p><a href="${links.https}">Open your Route Pass</a></p>` +
      `<p>Have the Routte app? <a href="${links.app}">Open it in the app</a></p>` +
      `<p>Keep this email: the link is your pass. Don't share it.</p>`;
};

export interface LivePass { title_th: string; title_en: string; expires_at: string | null; links: PassLinks }

/** One email listing every live pass for an address (the "resend my link" mail). */
export const resendEmailHtml = (locale: 'th' | 'en', passes: LivePass[]): { subject: string; html: string } => {
  const th = locale === 'th';
  const items = passes.map((p) => {
    const title = esc(th ? p.title_th : p.title_en);
    const until = p.expires_at ? new Date(p.expires_at).toISOString().slice(0, 10) : '';
    return th
      ? `<li><b>${title}</b>${until ? ` (ใช้ได้ถึง ${until})` : ''}<br><a href="${p.links.https}">เปิดบัตร</a> · <a href="${p.links.app}">เปิดในแอป</a></li>`
      : `<li><b>${title}</b>${until ? ` (valid until ${until})` : ''}<br><a href="${p.links.https}">Open pass</a> · <a href="${p.links.app}">Open in the app</a></li>`;
  }).join('');
  return th
    ? { subject: 'ลิงก์บัตรเส้นทาง Routte ของคุณ', html: `<p>นี่คือบัตรเส้นทางของคุณ</p><ul>${items}</ul><p>ลิงก์เหล่านี้คือบัตรของคุณ อย่าส่งต่อให้คนอื่น หากคุณไม่ได้ขอ โปรดละเว้นอีเมลนี้</p>` }
    : { subject: 'Your Routte Route Pass links', html: `<p>Here are your passes.</p><ul>${items}</ul><p>These links are your passes. Don't share them. If you didn't ask for this email, you can ignore it.</p>` };
};
