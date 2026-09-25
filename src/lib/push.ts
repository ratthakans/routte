// ROUTTE — push notifications (native FCM/APNs via @capacitor/push-notifications).
// Web is a no-op. On native we request permission, register, and store the
// device token in device_tokens (so the send-push edge function can reach it).
import { Capacitor } from '@capacitor/core';
import { supabase } from '@/integrations/supabase/client';

let started = false;
let foregroundHooked = false;

// Launch registers only a member who already said yes. Asking cold, on the
// first screen, stacked the notification dialog on top of the location one
// before the member had any reason to answer it. The question is asked at a
// moment that explains itself — setting off on a trip, or saving a card for
// scan-to-pay (the venue's charge request arrives as a notification).
export async function askForPush(): Promise<void> {
  return initPush({ prompt: true });
}

export async function initPush(opts: { prompt?: boolean } = {}): Promise<void> {
  if (started || !Capacitor.isNativePlatform()) return;
  started = true;
  try {
    const { PushNotifications } = await import('@capacitor/push-notifications');

    // Retry when the app comes back to the foreground. Turning notifications on
    // happens in Settings, i.e. outside the app, and iOS does not restart us on
    // the way back — so the one attempt made at launch had already failed and
    // nothing would ever try again. Registering once per foreground is cheap:
    // APNs returns the same token and register_push_token upserts.
    if (!foregroundHooked) {
      foregroundHooked = true;
      const { App } = await import('@capacitor/app');
      App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) { started = false; initPush(); }
      }).catch(() => { /* listener is a nicety, not the mechanism */ });
    }

    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'prompt' || perm.receive === 'prompt-with-rationale') {
      if (!opts.prompt) { started = false; return; }
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== 'granted') {
      // Let a later attempt through — the guard exists to stop duplicate
      // registrations, not to make one refusal permanent for the whole session.
      console.error('push permission not granted:', perm.receive);
      started = false;
      return;
    }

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
