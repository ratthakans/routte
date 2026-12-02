// Sharing a rendered card (trip recap, passport) out of the app.
//
// The obvious web version — build a File, hand it to navigator.share, fall back
// to an <a download> — is broken twice over on device, and the app shipped both
// halves broken while telling the user it had worked:
//
//   1. navigator.share is unreliable in WKWebView, and here it was called after
//      an `await` that renders the PNG, so the user gesture that authorises it
//      had already expired. It threw, into an empty catch.
//   2. <a download> with a blob: URL does nothing at all in WKWebView — there is
//      no WKDownloadDelegate wired up — yet the code toasted "Saved to device"
//      unconditionally, without checking anything.
//
// Native goes through @capacitor/share instead, which needs a real file on disk,
// hence the write to the cache directory. The web path keeps the download, where
// it actually works.
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

/**
 * 'shared' — handed to the OS share sheet (which is its own confirmation, so
 * callers should not toast). 'downloaded' — written to the browser's downloads,
 * which is silent and does need a toast. 'cancelled' — the user backed out.
 */
export type ShareImageResult = 'shared' | 'downloaded' | 'cancelled' | 'failed';

const toBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the rendered card'));
    reader.onload = () => {
      const url = String(reader.result);
      // Filesystem wants the payload only, not the `data:image/png;base64,` head.
      resolve(url.slice(url.indexOf(',') + 1));
    };
    reader.readAsDataURL(blob);
  });

// The plugin surfaces a user-dismissed sheet as a thrown error; it is not one,
// and it must not become a red toast.
const isCancel = (e: unknown): boolean =>
  /cancel|abort|dismiss/i.test(e instanceof Error ? e.message : String(e ?? ''));

export async function shareImage(opts: {
  blob: Blob;
  filename: string;
  title?: string;
  text?: string;
}): Promise<ShareImageResult> {
  const { blob, filename, title, text } = opts;

  if (Capacitor.isNativePlatform()) {
    try {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      await Filesystem.writeFile({
        path: filename,
        data: await toBase64(blob),
        directory: Directory.Cache,
      });
      const { uri } = await Filesystem.getUri({ path: filename, directory: Directory.Cache });
      await Share.share({ title, text, files: [uri], dialogTitle: title });
      return 'shared';
    } catch (e) {
      if (isCancel(e)) return 'cancelled';
      console.error('shareImage (native) failed', e);
      return 'failed';
    }
  }

  const file = new File([blob], filename, { type: blob.type || 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text });
      return 'shared';
    } catch (e) {
      if (isCancel(e)) return 'cancelled';
      // Fall through — a browser that advertises canShare can still refuse.
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // Revoking immediately can beat the download in some browsers.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'downloaded';
  } catch (e) {
    console.error('shareImage (download) failed', e);
    return 'failed';
  }
}
