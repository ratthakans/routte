import { allRoutes, type RouteStop } from '@/data/mockData';

export type ExploreCategory = 'places' | 'food' | 'activities';


export interface ExplorePOI extends RouteStop {
  city: string;
  exploreCategory: ExploreCategory;
  distanceMeters?: number;
  /** Experience Object — when to come and how it feels (catalog POIs only) */
  bestTime?: string[];
  moods?: string[];
  verified?: boolean;
  trustLevel?: 'verified' | 'registered' | 'discovered';
  trendScore?: number;
}

const PLACE_CATS = new Set(['Viewpoint', 'Heritage', 'Temple', 'Market', 'Nature', 'Culture']);
const FOOD_CATS = new Set(['Coffee', 'Food']);

const fromRoutes: ExplorePOI[] = [];
const seen = new Set<string>();
allRoutes.forEach((r) => {
  r.stops.forEach((s) => {
    const key = `${r.city}:${s.name}`;
    if (seen.has(key)) return;
    seen.add(key);
    let cat: ExploreCategory | null = null;
    if (PLACE_CATS.has(s.category)) cat = 'places';
    else if (FOOD_CATS.has(s.category)) cat = 'food';
    if (!cat) return;
    fromRoutes.push({ ...s, city: r.city, exploreCategory: cat });
  });
});

// Activities (hand-curated, use existing act-*.jpg assets via imageQuery key)
const activities: ExplorePOI[] = [
  { id: 'act-cm-elephant', name: 'Elephant Sanctuary', city: 'Chiang Mai', time: '', category: 'Activity', mood: 'Wild', distance: '12 km', rating: 4.9, reviews: 4200, description: 'ดูแลและอาบน้ำช้างในเขตอนุรักษ์ — ไม่มีการขี่ ไม่มีโซ่', highlights: ['ethical sanctuary', 'feed & bathe', 'half day'], openingHours: '08:00 – 16:00', crowdLevel: 'Moderate', imageQuery: 'activity elephant', exploreCategory: 'activities' },
  { id: 'act-cm-cooking', name: 'Thai Cooking Class', city: 'Chiang Mai', time: '', category: 'Activity', mood: 'Hands-on', distance: '4 km', rating: 4.8, reviews: 1850, description: 'เรียนทำข้าวซอย ผัดไทย ต้มยำกุ้ง พร้อมตลาดสด', highlights: ['market visit', '5 dishes', 'recipe book'], openingHours: '09:00 – 14:00', crowdLevel: 'Quiet', imageQuery: 'activity cooking', exploreCategory: 'activities' },
  { id: 'act-cm-zipline', name: 'Jungle Zipline', city: 'Chiang Mai', time: '', category: 'Activity', mood: 'Adrenaline', distance: '25 km', rating: 4.7, reviews: 3100, description: 'บินเหนือยอดไม้ในป่าฝน 30+ จุด', highlights: ['30+ platforms', 'rainforest', 'guided'], openingHours: '08:00 – 17:00', crowdLevel: 'Moderate', imageQuery: 'activity zipline', exploreCategory: 'activities' },
  { id: 'act-pk-kayak', name: 'Phang Nga Bay Kayak', city: 'Phuket', time: '', category: 'Activity', mood: 'Serene', distance: '40 km', rating: 4.9, reviews: 5600, description: 'พายเรือคายัคลอดถ้ำหินปูน อ่าวพังงา', highlights: ['hidden lagoons', 'sea caves', 'full day'], openingHours: '07:30 – 18:00', crowdLevel: 'Moderate', imageQuery: 'activity kayak', exploreCategory: 'activities' },
  { id: 'act-pk-squid', name: 'Night Squid Fishing', city: 'Phuket', time: '', category: 'Activity', mood: 'Local', distance: '5 km', rating: 4.5, reviews: 980, description: 'ตกหมึกกับเรือชาวประมงท้องถิ่น พร้อมย่างกินบนเรือ', highlights: ['local boat', 'fresh grilled', '4 hours'], openingHours: '18:00 – 22:00', crowdLevel: 'Quiet', imageQuery: 'activity foodtour', exploreCategory: 'activities' },
  { id: 'act-pk-diving', name: 'Coral Reef Diving', city: 'Phuket', time: '', category: 'Activity', mood: 'Adventurous', distance: '20 km', rating: 4.8, reviews: 3400, description: 'ดำน้ำลึกชมแนวปะการังเกาะราชา', highlights: ['PADI guide', '2 dives', 'lunch'], openingHours: '07:00 – 17:00', crowdLevel: 'Moderate', imageQuery: 'activity rafting', exploreCategory: 'activities' },
  { id: 'act-lp-carriage', name: 'Horse Carriage Tour', city: 'Lampang', time: '', category: 'Activity', mood: 'Nostalgic', distance: '0 km', rating: 4.6, reviews: 1200, description: 'นั่งรถม้าเลียบเมืองเก่าลำปาง 30 นาที', highlights: ['old town loop', '30 min', 'iconic'], openingHours: '08:00 – 18:00', crowdLevel: 'Moderate', imageQuery: 'activity atv', exploreCategory: 'activities' },
  { id: 'act-lp-ceramic', name: 'Ceramic Workshop', city: 'Lampang', time: '', category: 'Activity', mood: 'Creative', distance: '3 km', rating: 4.7, reviews: 540, description: 'ปั้นและเพนต์ชามไก่ลำปางด้วยตัวเอง', highlights: ['hands-on', 'take home', '2 hours'], openingHours: '09:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'activity ceramic', exploreCategory: 'activities' },
  { id: 'act-kb-rockclimb', name: 'Railay Rock Climbing', city: 'Krabi', time: '', category: 'Activity', mood: 'Epic', distance: '12 km', rating: 4.9, reviews: 2800, description: 'ปีนผาหินปูนที่ดีที่สุดของโลกที่หาดไร่เลย์', highlights: ['beginner OK', '500+ routes', 'gear included'], openingHours: '08:00 – 17:00', crowdLevel: 'Moderate', imageQuery: 'activity trekking', exploreCategory: 'activities' },
  { id: 'act-kb-island', name: '4 Islands Speedboat', city: 'Krabi', time: '', category: 'Activity', mood: 'Sunny', distance: '15 km', rating: 4.7, reviews: 6700, description: 'ทัวร์ 4 เกาะ ดำน้ำตื้น ทะเลแหวก', highlights: ['snorkel', 'lunch', 'separated sea'], openingHours: '08:30 – 16:00', crowdLevel: 'Busy', imageQuery: 'activity kayak', exploreCategory: 'activities' },
  { id: 'act-pai-rafting', name: 'Pai River Rafting', city: 'Pai', time: '', category: 'Activity', mood: 'Adrenaline', distance: '8 km', rating: 4.6, reviews: 890, description: 'ล่องแก่งแม่น้ำปาย ระดับ 2-3', highlights: ['grade 2-3', '3 hours', 'rainforest'], openingHours: '09:00 – 15:00', crowdLevel: 'Quiet', imageQuery: 'activity rafting', exploreCategory: 'activities' },
  { id: 'act-pai-wellness', name: 'Mountain Yoga Retreat', city: 'Pai', time: '', category: 'Activity', mood: 'Calm', distance: '5 km', rating: 4.8, reviews: 420, description: 'โยคะเช้าบนเขา พร้อมอาหารวีแกน', highlights: ['sunrise yoga', 'vegan brunch', '2 hours'], openingHours: '06:30 – 09:00', crowdLevel: 'Quiet', imageQuery: 'activity wellness', exploreCategory: 'activities' },
];

export const explorePOIs: ExplorePOI[] = [...fromRoutes, ...activities];

export const groupExplore = (city: string) => {
  const inCity = explorePOIs.filter((p) => p.city.toLowerCase() === city.toLowerCase());
  const fallback = inCity.length ? inCity : explorePOIs;
  return {
    places: fallback.filter((p) => p.exploreCategory === 'places'),
    food: fallback.filter((p) => p.exploreCategory === 'food'),
    activities: fallback.filter((p) => p.exploreCategory === 'activities'),
  };
};
