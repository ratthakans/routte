import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';

type State = 'idle' | 'starting' | 'scanning' | 'error';

/**
 * Camera QR scanner. Uses the native BarcodeDetector when available (fast,
 * Android WebView / Chrome) and falls back to jsQR over canvas frames
 * (iOS Safari, older browsers). Calls onResult once per detection.
 */
export function useQrScanner(onResult: (text: string) => void) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>();
  const firedRef = useRef(false);
  const [state, setState] = useState<State>('idle');
  const [error, setError] = useState<string | null>(null);

  const stop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setState('idle');
  }, []);

  const start = useCallback(async () => {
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
              if (codes[0]?.rawValue) return emit(codes[0].rawValue);
            } else {
              const canvas = canvasRef.current!;
              const w = v.videoWidth, h = v.videoHeight;
              if (w && h) {
                canvas.width = w; canvas.height = h;
                const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
                ctx.drawImage(v, 0, 0, w, h);
                const img = ctx.getImageData(0, 0, w, h);
                const found = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
                if (found?.data) return emit(found.data);
              }
            }
          } catch { /* keep scanning */ }
        }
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
