/** Turn-by-turn to a destination (web). Coordinates win — a name can resolve elsewhere. */
export function navigateTo(opts: { lat?: number | null; lng?: number | null; label?: string }): void {
  const { lat, lng, label } = opts;
  let url: string | null = null;
  if (lat != null && lng != null) url = `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${lat},${lng}`;
  else if (label) url = `https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=${encodeURIComponent(label)}`;
  if (url) window.open(url, '_blank', 'noopener,noreferrer');
}
