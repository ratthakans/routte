// Share text/links: the OS share sheet when the browser has one, else the clipboard.
export async function shareContent(opts: { title?: string; text?: string; url?: string }): Promise<boolean> {
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share) {
    try { await nav.share({ title: opts.title, text: opts.text, url: opts.url }); return true; } catch { return false; }
  }
  try { await navigator.clipboard.writeText([opts.text, opts.url].filter(Boolean).join(' ')); return true; } catch { return false; }
}
