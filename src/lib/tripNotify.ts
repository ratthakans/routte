// Local notifications for the active trip — nudge the traveler to the next stop
// even when the app is in their pocket. No-op on web.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const native = () => Capacitor.isNativePlatform();

export async function ensureNotifPermission(): Promise<boolean> {
  if (!native()) return false;
  try {
    const p = await LocalNotifications.checkPermissions();
    if (p.display === 'granted') return true;
    const r = await LocalNotifications.requestPermissions();
    return r.display === 'granted';
  } catch { return false; }
}

export async function notifyNextStop(name: string, etaMin?: number): Promise<void> {
  if (!native() || !name) return;
  try {
    await LocalNotifications.schedule({
      notifications: [{
        id: Math.floor(Date.now() % 100000),
        title: 'Next stop',
        body: etaMin ? `Head to ${name} · ~${etaMin} min away` : `Head to ${name}`,
        schedule: { at: new Date(Date.now() + 600) },
      }],
    });
  } catch { /* notifications unavailable — ignore */ }
}
