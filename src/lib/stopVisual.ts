import { getStopImage } from '@/lib/stopImages';
import { resolvePhotoUrl } from '@/lib/photoUrl';
import type { RouteStop } from '@/data/mockData';

export const stopImage = (s: RouteStop): string =>
  resolvePhotoUrl(s.photoUrl) || getStopImage(s.imageQuery, s.id, s.name);

export const stopTypeLabel = (s: RouteStop): { label: string; classes: string } => {
  if (s.type === 'commercial') {
    return { label: 'Commercial', classes: 'bg-accent/15 text-accent border border-accent/30' };
  }
  return { label: 'Landmark', classes: 'bg-activity-light text-[hsl(var(--activity))] border border-[hsl(var(--activity))]/30' };
};
