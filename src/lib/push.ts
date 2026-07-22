// ROUTTE — push notifications (native FCM/APNs via @capacitor/push-notifications).
// Web is a no-op. On native we request permission, register, and store the
// device token in device_tokens (so the send-push edge function can reach it).
import { Capacitor } from '@capacitor/core';
import { supabase } from '@/integrations/supabase/client';

let started = false;

export async function initPush(): Promise<void> {
  if (started || !Capacitor.isNativePlatform()) return;
  started = true;
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');

    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') return;

    await PushNotifications.addListener('registration', async (token) => {
      // Every failure here was swallowed, which is how device_tokens stayed
      // empty with nothing anywhere to say why. Without a row the member's
      // phone never buzzes and staff have to ask them to open the app.
      const { error } = await (supabase.rpc as any)('register_push_token', {
        p_token: token.value,
        p_platform: Capacitor.getPlatform(),
      });
      if (error) console.error('register_push_token failed', error.message);
    });
    await PushNotifications.addListener('registrationError', (err) => {
      console.error('push registration failed', JSON.stringify(err));
    });

    await PushNotifications.register();
  } catch (e) {
    console.error('initPush threw', String(e));
    started = false; // allow retry
  }
}
