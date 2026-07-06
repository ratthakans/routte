// Maps onboarding interest IDs → keyword tokens that we match against a POI's
// primaryType / category / imageQuery / name. Used by the Explore filter.

export const INTEREST_KEYWORDS: Record<string, string[]> = {
  art: ['art', 'gallery', 'museum', 'studio', 'craft'],
  nature: ['park', 'garden', 'nature', 'forest', 'waterfall', 'lake', 'river', 'viewpoint'],
  food: ['restaurant', 'food', 'street_food', 'bistro', 'eatery', 'noodle', 'thai'],
  history: ['historical', 'history', 'heritage', 'ruins', 'monument', 'old_town'],
  nightlife: ['bar', 'night_club', 'pub', 'rooftop', 'nightlife', 'live_music'],
  relaxation: ['spa', 'massage', 'chill', 'lounge', 'tea'],
  beach: ['beach', 'coast', 'sea', 'island', 'bay'],
  mountain: ['mountain', 'hill', 'peak', 'trek', 'hike', 'viewpoint'],
  temple: ['temple', 'wat', 'shrine', 'church', 'mosque', 'pagoda', 'place_of_worship'],
  market: ['market', 'bazaar', 'night_market', 'walking_street'],
  photography: ['viewpoint', 'scenic', 'photo', 'landmark', 'observation'],
  wellness: ['spa', 'yoga', 'wellness', 'retreat', 'massage'],
  cafe: ['cafe', 'coffee', 'bakery', 'dessert'],
  wine: ['bar', 'wine', 'cocktail', 'pub', 'speakeasy'],
  shopping: ['shopping', 'mall', 'boutique', 'store', 'market'],
  culture: ['museum', 'culture', 'theatre', 'theater', 'heritage', 'temple'],
  sunset: ['viewpoint', 'rooftop', 'beach', 'scenic', 'sunset'],
};

const toks = (...parts: (string | undefined | null)[]) =>
  parts.filter(Boolean).join(' ').toLowerCase();

export function poiMatchesInterests(poi: any, interestIds: string[]): boolean {
  if (!interestIds || interestIds.length === 0) return true;
  const hay = toks(poi?.primaryType, poi?.category, poi?.imageQuery, poi?.name);
  return interestIds.some((id) => (INTEREST_KEYWORDS[id] || [id]).some((k) => hay.includes(k)));
}

export function poiMatchesPrice(poi: any, priceFilter: string[]): boolean {
  if (!priceFilter || priceFilter.length === 0) return true;
  if (!poi?.priceLevel) return true; // unknown price → keep (don't empty the grid)
  return priceFilter.includes(poi.priceLevel);
}

/** Best-effort "open now" using the openingHours string we get from Places. */
export function poiIsOpenNow(poi: any): boolean | null {
  const oh: string | undefined = poi?.openingHours;
  if (!oh) return null;
  if (/24[\s/]*hours|open 24|always open/i.test(oh)) return true;
  // We don't have structured hours client-side; return null = unknown.
  return null;
}
