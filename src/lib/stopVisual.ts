import { getStopImage } from '@/lib/stopImages';
import { resolvePhotoUrl } from '@/lib/photoUrl';
import type { RouteStop } from '@/data/mockData';

export const stopImage = (s: RouteStop): string =>
  resolvePhotoUrl(s.photoUrl) || getStopImage(s.imageQuery, s.id, s.name);

// `label` is an i18n key: the chip is the one place a stop's type is shown
// to a member, and it used to read COMMERCIAL / LANDMARK in Thai screens.
export const stopTypeLabel = (s: RouteStop): { label: string; classes: string } => {
  if (s.type === 'commercial') {
    return { label: 'stop.typeCommercial', classes: 'bg-accent/15 text-accent border border-accent/30' };
  }
  return { label: 'stop.typeLandmark', classes: 'bg-activity-light text-[hsl(var(--activity))] border border-[hsl(var(--activity))]/30' };
};
