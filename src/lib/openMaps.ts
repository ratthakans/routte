// Open a destination in the device's Maps app for turn-by-turn navigation.
// Uses Google Maps universal links, which open the Google Maps app if installed
// (else the browser / Apple Maps). Works on web too.
export function navigateTo(opts: { lat?: number | null; lng?: number | null; label?: string }) {
  const { lat, lng, label } = opts;
  let url: string;
  if (lat != null && lng != null) {
    url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  } else if (label) {
    url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(label)}`;
  } else {
    return;
  }
  // _blank → Capacitor routes to the system browser / native Maps app.
  window.open(url, '_blank');
}
