import { getStopImage } from '@/lib/stopImages';

/**
 * onError handler for <img>: when a remote photo (Google Places / uploaded)
 * fails, swap to a per-POI deterministic gradient placeholder. The `seed`
 * (POI id or unique key) ensures different POIs get different placeholders
 * — no more "every card shows the same coffee photo".
 */
export const handleImgFallback = (imageQuery?: string, seed?: string, label?: string) =>
  (e: React.SyntheticEvent<HTMLImageElement>) => {
    const fallback = getStopImage(imageQuery || '', seed, label);
    const img = e.currentTarget;
    if (img.src !== fallback) img.src = fallback;
  };
