// Trust tier for any POI shown in ROUTTE.
// Verified = the venue's ownership was confirmed (claim approved) or an admin
//            marked it. Never bought: a paid package used to grant this badge,
//            and a badge anyone can buy tells a traveller nothing.
// Registered = curated DB POI (admin-added, has photo/description)
// Discovered = live Google Places result (id starts with 'gp:')

import type { ExplorePOI } from '@/data/exploreData';
import type { RouteStop } from '@/data/mockData';

export type TrustLevel = 'verified' | 'registered' | 'discovered';

export function trustLevelFor(p: {
  id?: string;
  placeId?: string;
  verified?: boolean;
}): TrustLevel {
  const id = p.id || p.placeId || '';
  if (id.startsWith('gp:')) return 'discovered';
  if (p.verified) return 'verified';
  return 'registered';
}

export const trustWeight: Record<TrustLevel, number> = {
  verified: 3,
  registered: 2,
  discovered: 1,
};

export const trustLabel: Record<TrustLevel, string> = {
  verified: 'Verified',
  registered: 'ROUTTE Pick',
  discovered: 'via Google',
};

// Decorate an array of POIs in-place style — returns new array with trustLevel set
export function withTrust<T extends { id?: string; placeId?: string; verified?: boolean }>(items: T[]): (T & { trustLevel: TrustLevel })[] {
  return items.map((p) => ({ ...p, trustLevel: trustLevelFor(p) }));
}

export const isExploreTrust = (p: ExplorePOI | RouteStop): TrustLevel => trustLevelFor(p as any);
