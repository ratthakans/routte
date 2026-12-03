// Sharing a rendered card (the Route Recap). Web path of the app's shareImage: the OS share sheet with
// the file where the browser supports it, otherwise a download.
export type ShareImageResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

const isCancel = (e: unknown): boolean => /cancel|abort|dismiss/i.test(e instanceof Error ? `${e.name} ${e.message}` : String(e ?? ''));

export async function shareImage(opts: { blob: Blob; filename: string; title?: string; text?: string }): Promise<ShareImageResult> {
  const { blob, filename, title, text } = opts;
  const file = new File([blob], filename, { type: blob.type || 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title, text }); return 'shared'; } catch (e) { if (isCancel(e)) return 'cancelled'; }
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  } catch { return 'failed'; }
}
