import stopCoffee from '@/assets/stop-coffee.webp';
import stopCulture from '@/assets/stop-culture.webp';
import stopTemple from '@/assets/stop-temple.webp';
import stopFood from '@/assets/stop-food.webp';
import stopArt from '@/assets/stop-art.webp';
import stopViewpoint from '@/assets/stop-viewpoint.webp';
import stopBistro from '@/assets/stop-bistro.webp';
import stopHeritage from '@/assets/stop-heritage.webp';
import stopMarket from '@/assets/stop-market.webp';
import actElephant from '@/assets/act-elephant.webp';
import actCooking from '@/assets/act-cooking.webp';
import actZipline from '@/assets/act-zipline.webp';
import actKayak from '@/assets/act-kayak.webp';
import actFoodtour from '@/assets/act-foodtour.webp';
import actRafting from '@/assets/act-rafting.webp';
import actAtv from '@/assets/act-atv.webp';
import actCeramic from '@/assets/act-ceramic.webp';
import actTrekking from '@/assets/act-trekking.webp';
import actWellness from '@/assets/act-wellness.webp';

const imageMap: Record<string, string> = {
  'coffee shop': stopCoffee,
  'walking street market': stopCulture,
  'thai temple': stopTemple,
  'riverside restaurant': stopFood,
  'ceramic art museum': stopArt,
  'sunset bridge': stopViewpoint,
  'rooftop bistro': stopBistro,
  'heritage teak house': stopHeritage,
  'night market': stopMarket,
  'activity elephant': actElephant,
  'activity cooking': actCooking,
  'activity zipline': actZipline,
  'activity kayak': actKayak,
  'activity foodtour': actFoodtour,
  'activity rafting': actRafting,
  'activity atv': actAtv,
  'activity ceramic': actCeramic,
  'activity trekking': actTrekking,
  'activity wellness': actWellness,
};

// Deterministic gradient palette pool — 12 cohesive coral/teal/violet pairs
const PALETTES: Array<[string, string]> = [
  ['#f97316', '#ea580c'], ['#fb923c', '#dc2626'], ['#f59e0b', '#b45309'],
  ['#10b981', '#047857'], ['#14b8a6', '#0f766e'], ['#06b6d4', '#0e7490'],
  ['#3b82f6', '#1d4ed8'], ['#6366f1', '#4338ca'], ['#8b5cf6', '#6d28d9'],
  ['#ec4899', '#be185d'], ['#f43f5e', '#9f1239'], ['#84cc16', '#4d7c0f'],
];

const hash = (s: string): number => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

const initials = (label?: string): string => {
  if (!label) return '·';
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '·';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
};

/**
 * Generates a deterministic SVG data-URL placeholder unique per POI.
 * Same seed → same gradient + initials, so POIs never collide visually.
 */
export const getPlaceholderImage = (seed: string, label?: string): string => {
  const h = hash(seed || label || 'routte');
  const [c1, c2] = PALETTES[h % PALETTES.length];
  const angle = (h % 7) * 30; // 0..180
  const txt = initials(label);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 280" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="g" gradientTransform="rotate(${angle})"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
<rect width="400" height="280" fill="url(#g)"/>
<circle cx="${(h % 300) + 50}" cy="${(h % 180) + 50}" r="80" fill="rgba(255,255,255,0.12)"/>
<circle cx="${((h * 3) % 300) + 50}" cy="${((h * 5) % 200) + 40}" r="55" fill="rgba(0,0,0,0.10)"/>
<text x="200" y="160" font-family="-apple-system,system-ui,sans-serif" font-size="84" font-weight="800" fill="rgba(255,255,255,0.92)" text-anchor="middle" letter-spacing="-2">${txt}</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};

/**
 * Resolve image for a stop / POI.
 * 1) If imageQuery matches a curated local asset → use it (hand-picked activities)
 * 2) Otherwise generate a per-POI deterministic gradient placeholder (no duplicates)
 */
export const getStopImage = (imageQuery: string, seed?: string, label?: string): string => {
  if (imageQuery && imageMap[imageQuery]) return imageMap[imageQuery];
  return getPlaceholderImage(seed || imageQuery || 'routte', label);
};

