// On a device, location goes through iOS/Android — not the webview.
//
// Seven screens ask for the traveller's position through navigator.geolocation.
// Inside the Capacitor webview that is WebKit's own permission, so iOS showed a
// second prompt — titled "localhost", in English — right after the app's real
// one: three system dialogs in a row on first open. This swaps the webview's
// geolocation (and the permission query that goes with it) for the native
// plugin, so every existing call site keeps working and there is one prompt,
// worded by Info.plist.
//
// Imported statically on purpose: a lazy import() of a Capacitor plugin can
// hang for good in this webview (see the IAP note in the project memory).
import { Capacitor } from '@capacitor/core';
import { Geolocation, type Position } from '@capacitor/geolocation';

type Ok = (p: GeolocationPosition) => void;
type Fail = ((e: GeolocationPositionError) => void) | null | undefined;

const toPosition = (p: Position): GeolocationPosition => {
  const c = p.coords;
  const coords = {
    latitude: c.latitude, longitude: c.longitude, accuracy: c.accuracy,
    altitude: c.altitude ?? null, altitudeAccuracy: c.altitudeAccuracy ?? null,
    heading: c.heading ?? null, speed: c.speed ?? null,
  };
  return { coords: { ...coords, toJSON: () => coords }, timestamp: p.timestamp, toJSON: () => ({ coords, timestamp: p.timestamp }) } as GeolocationPosition;
};

const toError = (e: unknown): GeolocationPositionError => {
  const message = e instanceof Error ? e.message : String(e ?? 'Location unavailable');
  const code = /denied|permission|not authorized|disabled/i.test(message) ? 1 : /time ?out/i.test(message) ? 3 : 2;
  return { code, message, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError;
};

export function installNativeGeolocation(): void {
  if (!Capacitor.isNativePlatform() || typeof navigator === 'undefined') return;

  let nextId = 1;
  const watches = new Map<number, string>();
  const cleared = new Set<number>();

  const geo: Geolocation = {
    getCurrentPosition(ok: Ok, fail?: Fail, opts?: PositionOptions) {
      Geolocation.getCurrentPosition({
        enableHighAccuracy: opts?.enableHighAccuracy ?? false,
        timeout: opts?.timeout ?? 15000,
        maximumAge: opts?.maximumAge ?? 0,
      }).then((p) => ok(toPosition(p))).catch((e) => fail?.(toError(e)));
    },
    watchPosition(ok: Ok, fail?: Fail, opts?: PositionOptions) {
      const id = nextId++;
      Geolocation.watchPosition({
        enableHighAccuracy: opts?.enableHighAccuracy ?? false,
        timeout: opts?.timeout ?? 15000,
        maximumAge: opts?.maximumAge ?? 0,
      }, (p, err) => {
        if (cleared.has(id)) return;
        if (err) fail?.(toError(err));
        else if (p) ok(toPosition(p));
      }).then((callbackId) => {
        // Cleared before the plugin answered: stop it now.
        if (cleared.has(id)) void Geolocation.clearWatch({ id: callbackId });
        else watches.set(id, callbackId);
      }).catch((e) => fail?.(toError(e)));
      return id;
    },
    clearWatch(id: number) {
      cleared.add(id);
      const callbackId = watches.get(id);
      if (callbackId) { watches.delete(id); void Geolocation.clearWatch({ id: callbackId }); }
    },
  } as Geolocation;

  try {
    Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });
  } catch { return; }

  // Callers check navigator.permissions first (granted → ask silently, denied
  // → stay quiet). Answer that from the OS too, or WebKit keeps its own state.
  const perms = (navigator as any).permissions;
  if (perms?.query) {
    const original = perms.query.bind(perms);
    perms.query = async (desc: PermissionDescriptor) => {
      if (desc?.name !== 'geolocation') return original(desc);
      try {
        const { location } = await Geolocation.checkPermissions();
        const state = location === 'granted' ? 'granted' : location === 'denied' ? 'denied' : 'prompt';
        return { state, name: 'geolocation', onchange: null, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false } as unknown as PermissionStatus;
      } catch {
        return original(desc);
      }
    };
  }
}
