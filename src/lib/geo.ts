import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { haptic } from '@/lib/haptic';
import i18n from '@/i18n';

export type LatLng = { lat: number; lng: number };

/** Haversine distance in meters */
export const distanceMeters = (a: LatLng, b: LatLng): number => {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.sqrt(h));
};

export const formatDistance = (m: number): string =>
  m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;

/** ETA in minutes given mode */
export const etaMinutes = (meters: number, mode: 'walk' | 'bike' | 'motorbike' | 'car'): number => {
  const speedKmh = mode === 'walk' ? 4.5 : mode === 'bike' ? 14 : mode === 'motorbike' ? 25 : 35;
  return Math.max(1, Math.round((meters / 1000) / speedKmh * 60));
};

export type GpsStatus = 'idle' | 'live' | 'reconnecting' | 'error' | 'paused';

export type GpsState = {
  position: LatLng | null;
  accuracy: number | null;
  error: string | null;
  supported: boolean;
  status: GpsStatus;
};

export const useGps = (active: boolean = true): GpsState => {
  const [state, setState] = useState<GpsState>({
    position: null,
    accuracy: null,
    error: null,
    supported: typeof navigator !== 'undefined' && 'geolocation' in navigator,
    status: 'idle',
  });
  const watchId = useRef<number | null>(null);
  const reconnectTimer = useRef<number | null>(null);
  const reconnectAttempt = useRef(0);
  const lowAccuracyStrikes = useRef(0);

  useEffect(() => {
    if (!active || !state.supported) return;

    const clearWatch = () => {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
      }
    };

    const startWatch = () => {
      clearWatch();
      setState((s) => ({ ...s, status: s.position ? 'reconnecting' : 'idle' }));
      watchId.current = navigator.geolocation.watchPosition(
        (pos) => {
          reconnectAttempt.current = 0;
          const acc = pos.coords.accuracy;
          // Track repeated low-accuracy fixes; flag as reconnecting if 2+ strikes in a row
          if (acc > 100) lowAccuracyStrikes.current += 1;
          else lowAccuracyStrikes.current = 0;
          const status: GpsStatus = lowAccuracyStrikes.current >= 2 ? 'reconnecting' : 'live';
          setState((s) => ({
            ...s,
            position: { lat: pos.coords.latitude, lng: pos.coords.longitude },
            accuracy: acc,
            error: null,
            status,
          }));
        },
        (err) => {
          // PERMISSION_DENIED is terminal — retrying forever just shows an
          // endless "Reconnecting…" spinner. Surface a clear error instead so
          // the UI can tell the user to enable location in Settings.
          // (On device the code comes from the plugin's own error code — see
          // lib/nativeGeolocation — so "location services off" lands here too.)
          if (err.code === 1) {
            // And stop the watch itself: coming back to the app re-tries once
            // (they may have just flipped it on in Settings), nothing else does.
            clearWatch();
            if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
            setState((s) => ({ ...s, error: i18n.t('activeTrip.gpsPermissionDenied'), status: 'error' }));
            return;
          }
          setState((s) => ({ ...s, error: i18n.t('activeTrip.gpsUnavailable'), status: 'reconnecting' }));
          // Exponential backoff retry: 1s, 2s, 4s, max 8s
          const delay = Math.min(8000, 1000 * Math.pow(2, reconnectAttempt.current));
          reconnectAttempt.current += 1;
          if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
          reconnectTimer.current = window.setTimeout(startWatch, delay);
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
      );
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        clearWatch();
        if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
        setState((s) => ({ ...s, status: 'paused' }));
      } else {
        // Re-acquire shortly after returning. Parked in the same ref the retry
        // path uses, so unmounting inside this window cannot leave a watch
        // running with nothing to clear it — GPS would stay on for the rest of
        // the session, which on a phone in someone's pocket is a battery bug.
        setState((s) => ({ ...s, status: 'reconnecting' }));
        if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
        reconnectTimer.current = window.setTimeout(startWatch, 200);
      }
    };

    startWatch();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearWatch();
      if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, state.supported]);

  return state;
};

export const vibrate = (pattern: number | number[]) => {
  // Native taptics (works on iOS, unlike navigator.vibrate); web falls back.
  if (Capacitor.isNativePlatform()) { haptic('medium'); return; }
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try { navigator.vibrate(pattern); } catch {}
  }
};

/**
 * Speak a short phrase via the Web Speech API; safe no-op when unsupported.
 *
 * The default follows the app's language rather than being fixed to en-US:
 * callers pass an already-translated string, so a Thai arrival cue was being
 * read aloud by an English voice — which is not accented Thai, it is noise.
 */
export const speak = (text: string, lang?: string) => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang || (i18n.language?.startsWith('th') ? 'th-TH' : 'en-US');
    u.rate = 1.0;
    u.volume = 1.0;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  } catch {}
};
