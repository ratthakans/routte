import i18n from '@/i18n';
import type { TransportMode } from '@/stores/useRouteStore';

/** Parse a distance string like "12 km", "900 m", "1.5 km" into meters. */
export const parseDistanceMeters = (s: string): number => {
  if (!s) return 0;
  const m = s.trim().match(/([\d.]+)\s*(km|m)/i);
  if (!m) return 0;
  const n = parseFloat(m[1]);
  return m[2].toLowerCase() === 'km' ? n * 1000 : n;
};

/** Format distance + ETA based on transport, from a raw meters value. */
export const formatTransportFromMeters = (
  meters: number,
  mode: TransportMode,
): string => {
  if (!meters || meters <= 0) return '—';
  const speedKmh = mode === 'walk' ? 4.5 : mode === 'bike' ? 14 : mode === 'motorbike' ? 25 : 35;
  const minutes = Math.max(1, Math.round((meters / 1000) / speedKmh * 60));
  const dist = meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
  // Past half an hour "192 min walk" stops meaning anything — the distance
  // alone reads better and fits a card. Under that, the minutes are the point.
  if (minutes > 30) return dist;
  const key = mode === 'walk' ? 'explore.walkMin' : mode === 'car' ? 'explore.driveMin' : 'explore.rideMin';
  return i18n.t(key, { min: minutes });
};

/** Format distance + ETA based on transport. e.g. "12 min walk · 900 m" */
export const formatTransportDistance = (
  rawDistance: string,
  mode: TransportMode,
): string => {
  const meters = parseDistanceMeters(rawDistance);
  if (meters <= 0) return rawDistance || '—';
  return formatTransportFromMeters(meters, mode);
};
