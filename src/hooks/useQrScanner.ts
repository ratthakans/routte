import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';

type State = 'idle' | 'starting' | 'scanning' | 'error';

interface Options {
  /** Return false for a code that isn't one of ours. The camera keeps running
   *  instead of firing onResult, so a foreign QR sitting in frame doesn't make
   *  the caller restart getUserMedia over and over. */
  accept?: (text: string) => boolean;
  /** Told about a rejected code — at most once per `rejectCooldownMs` for the
   *  same text, so a code held in frame doesn't fire every animation frame. */
  onReject?: (text: string) => void;
  rejectCooldownMs?: number;
}

/**
 * Camera QR scanner. Uses the native BarcodeDetector when available (fast,
 * Android WebView / Chrome) and falls back to jsQR over canvas frames
 * (iOS Safari, older browsers). Calls onResult once per accepted detection,
 * then stops the camera; call start() again for the next one.
 */
export function useQrScanner(onResult: (text: string) => void, opts: Options = {}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>();
  const firedRef = useRef(false);
  // Read through refs so the running frame loop always sees the latest
  // callbacks without start() being rebuilt (and the camera restarted).
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const lastRejectRef = useRef<{ text: string; at: number } | null>(null);
  const [state, setState] = useState<State>('idle');
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setState('idle');
  }, []);

  const start = useCallback(async () => {
    // A second start() while the camera is live would orphan the first stream
    // (the camera light stays on) — release it before asking for another.
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    lastRejectRef.current = null;
    firedRef.current = false;
    setError(null);
    setState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }, audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) { stop(); return; }
      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      await video.play();
      setState('scanning');

      // Native fast-path
      const BD = (window as any).BarcodeDetector;
      const detector = BD ? new BD({ formats: ['qr_code'] }) : null;

      const emit = (text: string) => {
        if (firedRef.current) return;
        const { accept, onReject, rejectCooldownMs = 1500 } = optsRef.current;
        if (accept && !accept(text)) {
          const now = Date.now();
          const last = lastRejectRef.current;
          if (!last || last.text !== text || now - last.at > rejectCooldownMs) {
            lastRejectRef.current = { text, at: now };
            onReject?.(text);
          }
          return; // keep scanning — the loop schedules the next frame
        }
        firedRef.current = true;
        onResult(text);
        stop();
      };

      const loop = async () => {
        if (firedRef.current || !videoRef.current) return;
        const v = videoRef.current;
        if (v.readyState === v.HAVE_ENOUGH_DATA) {
          try {
            if (detector) {
              const codes = await detector.detect(v);
              if (codes[0]?.rawValue) emit(codes[0].rawValue);
            } else {
              const canvas = canvasRef.current!;
              const w = v.videoWidth, h = v.videoHeight;
              if (w && h) {
                canvas.width = w; canvas.height = h;
                const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
                ctx.drawImage(v, 0, 0, w, h);
                const img = ctx.getImageData(0, 0, w, h);
                const found = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
                if (found?.data) emit(found.data);
              }
            }
          } catch { /* keep scanning */ }
        }
        // An accepted code stopped the camera inside emit(); don't re-arm.
        if (firedRef.current || !streamRef.current) return;
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (e: any) {
      setState('error');
      setError(
        e?.name === 'NotAllowedError'
          ? 'Camera permission denied. Enable it in your browser settings.'
          : 'Could not start the camera.',
      );
    }
  }, [onResult, stop]);

  useEffect(() => () => stop(), [stop]);

  return { videoRef, canvasRef, start, stop, state, error };
}
