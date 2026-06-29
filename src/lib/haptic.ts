/**
 * Tiny haptic helper for key actions. Uses native taptics on iOS/Android
 * (@capacitor/haptics) and falls back to the Web Vibration API on the web.
 * navigator.vibrate does NOT work on iOS — the native path is what makes
 * haptics actually fire on iPhone.
 * Usage: haptic('light') on togglePick / complete stop / build.
 */
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

type Strength = 'light' | 'medium' | 'heavy' | 'success';

const PATTERNS: Record<Strength, number | number[]> = {
  light: 8,
  medium: 16,
  heavy: 32,
  success: [10, 40, 12],
};

export function haptic(strength: Strength = 'light') {
  if (Capacitor.isNativePlatform()) {
    try {
      if (strength === 'success') {
        Haptics.notification({ type: NotificationType.Success }).catch(() => {});
      } else {
        const style = strength === 'heavy' ? ImpactStyle.Heavy
          : strength === 'medium' ? ImpactStyle.Medium : ImpactStyle.Light;
        Haptics.impact({ style }).catch(() => {});
      }
    } catch { /* noop */ }
    return;
  }
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try { navigator.vibrate(PATTERNS[strength]); } catch { /* noop */ }
  }
}
