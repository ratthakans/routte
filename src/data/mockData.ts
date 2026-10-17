export type POIType = 'public' | 'commercial';
export type RouteCategory = 'culture' | 'commercial' | 'hero';

export interface RouteStop {
  id: string;
  name: string;
  time: string;
  category: string;
  mood: string;
  distance: string;
  rating: number;
  reviews: number;
  description: string;
  highlights: string[];
  openingHours: string;
  crowdLevel: 'Quiet' | 'Moderate' | 'Busy';
  imageQuery: string;
  // Routte fields (optional — present when route comes from edge function)
  type?: POIType;
  placeId?: string;
  lat?: number;
  lng?: number;
  photoUrl?: string;
  address?: string;
  // 6/3/1 design rule fields
  dwellMinutes?: number;
  activity?: string;
  routeCategory?: RouteCategory;
  primaryType?: string;
  // Trust + storytelling fields
  verified?: boolean;
  trustLevel?: 'verified' | 'registered' | 'discovered';
  chapterTitle?: string;
  narrativeBridge?: string;
  interestEcho?: string[];
  // Live hours awareness (from generate-route)
  openNow?: boolean;
  closesInMin?: number | null;
  // Partner booking link (pois.affiliate_url pass-through)
  affiliateUrl?: string;
  affiliateLabel?: string;
  // Experience Object layers (catalog POIs with a reviewed story)
  story?: string;
  /** who told it: 'merchant' (the owner), 'curator' (Routte), 'community' */
  storySource?: string;
  hostName?: string;
  hostRole?: string;
  sinceYear?: number;
  live?: Array<{ kind: LiveKind; note?: string | null }>;
  /** "Why Routte picked this" — one line, written from the story and the moment */
  why?: string;
  // Experience v2 — what a curator brought back from standing there
  bestMoment?: string;
  goodFor?: string[];
  orderThis?: string;
  insiderTip?: string;
  avoidWhen?: string;
  noise?: string;
  pricePerPerson?: number;
  /** people who answered "yes, it matched" */
  confirmedBy?: number;
  /** where description/highlights/activity came from — see placeText() */
  textOrigin?: 'local' | 'interim' | null;
  /** plain facts on an interim stop (no prose) — see placeFacts() / FactsCard */
  facts?: { area?: string; hours?: string; hoursToday?: string; category?: string; priceLevel?: string };
}

export type LiveKind = 'sold_out' | 'closing_early' | 'live_music' | 'special' | 'busy' | 'quiet';

export interface GeneratedRoute {
  id: string;
  name: string;
  concept: string;
  city: string;
  date: string;
  stops: RouteStop[];
  totalDistance: string;
  momentOfDay: string;
  transport?: 'walk' | 'bike' | 'motorbike' | 'car';
  daypart?: 'morning' | 'afternoon' | 'evening' | 'night';
  center?: { lat: number; lng: number };
  openingLine?: string;
  closingLine?: string;
  persona?: string;
}

const today = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

export const allRoutes: GeneratedRoute[] = [
  // Lampang
  {
    id: 'r1', name: 'Golden Hour Lampang', concept: 'A curated morning-to-sunset route through Lampang\'s most soulful corners — blending riverside calm, local craft, and golden-hour magic.', city: 'Lampang', date: today, totalDistance: '12.4 km', momentOfDay: 'Sunset at Ratsadaphisek Bridge — the river turned gold.',
    stops: [
      { id: 's1', name: 'Aroma Café & Roastery', time: '08:30', category: 'Coffee', mood: 'Energizing', distance: 'Start', rating: 4.6, reviews: 892, description: 'A specialty coffee roastery nestled in a restored wooden shophouse.', highlights: ['single-origin beans', 'wooden interior', 'quiet mornings'], openingHours: '07:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'coffee shop' },
      { id: 's2', name: 'Kad Kong Ta Walking Street', time: '09:45', category: 'Culture', mood: 'Vibrant', distance: '1.2 km', rating: 4.4, reviews: 2340, description: 'A century-old walking street lined with Sino-Portuguese architecture.', highlights: ['heritage architecture', 'local crafts', 'street food'], openingHours: '08:00 – 18:00', crowdLevel: 'Moderate', imageQuery: 'walking street market' },
      { id: 's3', name: 'Wat Phra Kaeo Don Tao', time: '11:00', category: 'Temple', mood: 'Serene', distance: '2.1 km', rating: 4.7, reviews: 1856, description: 'One of Lampang\'s most revered temples with Burmese-style chapel.', highlights: ['Burmese architecture', 'emerald Buddha history', 'peaceful grounds'], openingHours: '06:00 – 18:00', crowdLevel: 'Quiet', imageQuery: 'thai temple' },
      { id: 's4', name: 'Riverside Kitchen', time: '12:30', category: 'Food', mood: 'Relaxed', distance: '1.8 km', rating: 4.5, reviews: 1204, description: 'Farm-to-table Thai cuisine overlooking the Wang River.', highlights: ['river view', 'cozy vibe', 'local favorite'], openingHours: '10:00 – 21:00', crowdLevel: 'Moderate', imageQuery: 'riverside restaurant' },
      { id: 's5', name: 'Dhanabadee Ceramic Museum', time: '14:30', category: 'Art', mood: 'Inspiring', distance: '3.2 km', rating: 4.3, reviews: 678, description: 'A living museum showcasing Lampang\'s famous chicken bowl ceramics.', highlights: ['ceramic workshops', 'local art history', 'unique souvenirs'], openingHours: '09:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'ceramic art museum' },
      { id: 's6', name: 'Ratsadaphisek Bridge', time: '17:00', category: 'Viewpoint', mood: 'Magical', distance: '4.1 km', rating: 4.8, reviews: 3102, description: 'The iconic iron bridge — Lampang\'s most photographed sunset spot.', highlights: ['golden hour views', 'iconic landmark', 'romantic atmosphere'], openingHours: 'Open 24h', crowdLevel: 'Busy', imageQuery: 'sunset bridge' },
    ],
  },
  {
    id: 'r1b', name: 'Lampang Horse Carriage Trail', concept: 'รถม้า กาแฟ และวัดพม่า — สัมผัสลำปางในจังหวะชีวิตช้าๆ', city: 'Lampang', date: today, totalDistance: '8.5 km', momentOfDay: 'นั่งรถม้าผ่านเมืองเก่ายามบ่ายแก่',
    stops: [
      { id: 'lp1', name: 'ร้านกาแฟถ้วยแรก', time: '08:00', category: 'Coffee', mood: 'Cozy', distance: 'Start', rating: 4.5, reviews: 340, description: 'คาเฟ่เล็กๆ ในตึกเก่า กาแฟสดคั่วสดทุกเช้า', highlights: ['local roast', 'quiet spot'], openingHours: '07:00 – 16:00', crowdLevel: 'Quiet', imageQuery: 'coffee shop' },
      { id: 'lp2', name: 'บ้านเสานัก', time: '09:30', category: 'Heritage', mood: 'Nostalgic', distance: '1.0 km', rating: 4.5, reviews: 890, description: 'บ้านไม้สักเก่า 100 ปี มีเสา 116 ต้น', highlights: ['116 teak pillars', 'museum'], openingHours: '10:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'heritage teak house' },
      { id: 'lp3', name: 'วัดศรีชุม', time: '11:00', category: 'Temple', mood: 'Serene', distance: '1.5 km', rating: 4.6, reviews: 1200, description: 'วัดสไตล์พม่า สวยงามด้วยไม้แกะสลัก', highlights: ['Burmese style', 'wood carving'], openingHours: '06:00 – 18:00', crowdLevel: 'Quiet', imageQuery: 'thai temple' },
      { id: 'lp4', name: 'ก๋วยเตี๋ยวลำปาง', time: '12:00', category: 'Food', mood: 'Authentic', distance: '0.8 km', rating: 4.4, reviews: 2100, description: 'ก๋วยเตี๋ยวหมูตุ๋น สูตรโบราณ', highlights: ['pork noodle', 'local legend'], openingHours: '08:00 – 14:00', crowdLevel: 'Busy', imageQuery: 'riverside restaurant' },
      { id: 'lp5', name: 'จุดชมวิวสะพาน', time: '16:30', category: 'Viewpoint', mood: 'Golden', distance: '3.2 km', rating: 4.7, reviews: 1800, description: 'ชมพระอาทิตย์ตกริมแม่น้ำวัง', highlights: ['sunset', 'river view'], openingHours: 'Open 24h', crowdLevel: 'Moderate', imageQuery: 'sunset bridge' },
    ],
  },
  // Chiang Mai
  {
    id: 'r2', name: 'Temple Trail Chiang Mai', concept: 'Ancient temples, hidden alleys, and the spiritual heartbeat of the old city — from dawn prayers to twilight markets.', city: 'Chiang Mai', date: today, totalDistance: '9.8 km', momentOfDay: 'Monks chanting at Wat Chedi Luang as the sun set behind the ruins.',
    stops: [
      { id: 't1', name: 'Ristr8to Lab', time: '08:00', category: 'Coffee', mood: 'Energizing', distance: 'Start', rating: 4.7, reviews: 1523, description: 'World latte art champion\'s flagship café.', highlights: ['award-winning coffee', 'latte art'], openingHours: '07:00 – 18:00', crowdLevel: 'Moderate', imageQuery: 'coffee shop' },
      { id: 't2', name: 'Wat Chedi Luang', time: '09:30', category: 'Temple', mood: 'Serene', distance: '0.8 km', rating: 4.8, reviews: 4521, description: 'A 14th-century temple with a massive ruined chedi.', highlights: ['ancient ruins', 'monk chat'], openingHours: '06:00 – 18:00', crowdLevel: 'Moderate', imageQuery: 'thai temple' },
      { id: 't3', name: 'Wat Phra Singh', time: '11:00', category: 'Temple', mood: 'Peaceful', distance: '1.2 km', rating: 4.7, reviews: 3890, description: 'Home to the revered Phra Singh Buddha image.', highlights: ['Lanna murals', 'golden chapel'], openingHours: '06:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'thai temple' },
      { id: 't4', name: 'Khao Soi Mae Sai', time: '12:15', category: 'Food', mood: 'Authentic', distance: '1.5 km', rating: 4.6, reviews: 2156, description: 'Legendary khao soi — the best in Chiang Mai.', highlights: ['legendary khao soi', 'cash only'], openingHours: '10:00 – 14:00', crowdLevel: 'Busy', imageQuery: 'riverside restaurant' },
      { id: 't5', name: 'Tha Phae Gate', time: '14:00', category: 'Heritage', mood: 'Historic', distance: '2.3 km', rating: 4.3, reviews: 5670, description: 'The iconic eastern gate of the old city wall.', highlights: ['historic gate', 'photo spot'], openingHours: 'Open 24h', crowdLevel: 'Moderate', imageQuery: 'heritage teak house' },
      { id: 't6', name: 'Sunday Walking Street', time: '17:00', category: 'Market', mood: 'Vibrant', distance: '3.0 km', rating: 4.5, reviews: 6230, description: 'Famous Ratchadamnoen walking street market.', highlights: ['street food', 'handmade crafts'], openingHours: '16:00 – 22:00', crowdLevel: 'Busy', imageQuery: 'night market' },
    ],
  },
  {
    id: 'r2b', name: 'Nimman & Night Bazaar', concept: 'ย่านนิมมาน คาเฟ่ สตรีทอาร์ต และไนท์บาซาร์ — เชียงใหม่ยามค่ำ', city: 'Chiang Mai', date: today, totalDistance: '7.2 km', momentOfDay: 'แสงไฟนีออนที่ถนนนิมมานยามค่ำ',
    stops: [
      { id: 'cm1', name: 'Graph Café', time: '09:00', category: 'Coffee', mood: 'Artsy', distance: 'Start', rating: 4.6, reviews: 1200, description: 'คาเฟ่มินิมอลในซอยเก่าเมืองเชียงใหม่', highlights: ['minimal design', 'specialty coffee'], openingHours: '08:00 – 17:00', crowdLevel: 'Moderate', imageQuery: 'coffee shop' },
      { id: 'cm2', name: 'Nimmanhaemin Art Walk', time: '10:30', category: 'Art', mood: 'Creative', distance: '2.0 km', rating: 4.4, reviews: 980, description: 'เดินชมสตรีทอาร์ตตลอดถนนนิมมาน', highlights: ['street art', 'boutiques'], openingHours: 'Open 24h', crowdLevel: 'Moderate', imageQuery: 'ceramic art museum' },
      { id: 'cm3', name: 'ข้าวซอยแม่มะลิ', time: '12:00', category: 'Food', mood: 'Authentic', distance: '1.0 km', rating: 4.7, reviews: 3400, description: 'ข้าวซอยเข้มข้น สูตรดั้งเดิม', highlights: ['rich curry', 'local favorite'], openingHours: '10:00 – 15:00', crowdLevel: 'Busy', imageQuery: 'riverside restaurant' },
      { id: 'cm4', name: 'MAYA Mall Rooftop', time: '14:30', category: 'Viewpoint', mood: 'Chill', distance: '1.5 km', rating: 4.2, reviews: 760, description: 'ชมวิวดอยสุเทพจากชั้นดาดฟ้า', highlights: ['Doi Suthep view', 'chill spot'], openingHours: '10:00 – 22:00', crowdLevel: 'Quiet', imageQuery: 'sunset bridge' },
      { id: 'cm5', name: 'Night Bazaar', time: '18:00', category: 'Market', mood: 'Vibrant', distance: '2.7 km', rating: 4.5, reviews: 5200, description: 'ตลาดกลางคืนที่ใหญ่ที่สุดในเชียงใหม่', highlights: ['handicrafts', 'street food'], openingHours: '17:00 – 23:00', crowdLevel: 'Busy', imageQuery: 'night market' },
    ],
  },
  // Bangkok
  {
    id: 'r3', name: 'Riverside Bangkok Drift', concept: 'Follow the Chao Phraya River from ancient palaces to rooftop bars.', city: 'Bangkok', date: today, totalDistance: '14.6 km', momentOfDay: 'Twilight cocktails with the Temple of Dawn glowing across the river.',
    stops: [
      { id: 'b1', name: 'Blue Whale Café', time: '09:00', category: 'Coffee', mood: 'Trendy', distance: 'Start', rating: 4.4, reviews: 3210, description: 'Instagrammable café with blue-tiled interiors.', highlights: ['blue tile walls', 'butterfly pea latte'], openingHours: '08:00 – 18:00', crowdLevel: 'Moderate', imageQuery: 'coffee shop' },
      { id: 'b2', name: 'Wat Pho', time: '10:30', category: 'Temple', mood: 'Awe-inspiring', distance: '1.0 km', rating: 4.8, reviews: 12340, description: 'Home to the massive Reclining Buddha.', highlights: ['Reclining Buddha', 'Thai massage school'], openingHours: '08:00 – 18:30', crowdLevel: 'Busy', imageQuery: 'thai temple' },
      { id: 'b3', name: 'Pak Khlong Talat', time: '12:00', category: 'Market', mood: 'Colorful', distance: '1.8 km', rating: 4.3, reviews: 2450, description: 'Bangkok\'s biggest flower market.', highlights: ['fresh flowers', 'photo paradise'], openingHours: 'Open 24h', crowdLevel: 'Moderate', imageQuery: 'walking street market' },
      { id: 'b4', name: 'Thipsamai Pad Thai', time: '13:00', category: 'Food', mood: 'Legendary', distance: '2.2 km', rating: 4.6, reviews: 8760, description: 'The most famous pad thai in Bangkok since 1966.', highlights: ['egg-wrapped pad thai', 'legendary taste'], openingHours: '10:00 – 21:00', crowdLevel: 'Busy', imageQuery: 'riverside restaurant' },
      { id: 'b5', name: 'Wat Arun', time: '15:30', category: 'Temple', mood: 'Iconic', distance: '3.5 km', rating: 4.9, reviews: 15200, description: 'Temple of Dawn with porcelain-encrusted spire.', highlights: ['iconic spire', 'sunset views'], openingHours: '08:00 – 18:00', crowdLevel: 'Busy', imageQuery: 'thai temple' },
      { id: 'b6', name: 'Eagle Nest Rooftop Bar', time: '18:00', category: 'Viewpoint', mood: 'Magical', distance: '4.1 km', rating: 4.5, reviews: 1980, description: 'Rooftop bar with panoramic river views.', highlights: ['river panorama', 'craft cocktails'], openingHours: '17:00 – 00:00', crowdLevel: 'Moderate', imageQuery: 'sunset bridge' },
    ],
  },
  {
    id: 'r3b', name: 'Chinatown After Dark', concept: 'ไชน่าทาวน์ยามค่ำ — สตรีทฟู้ด ตรอกซอย และมนต์เสน่ห์ยามดึก', city: 'Bangkok', date: today, totalDistance: '5.2 km', momentOfDay: 'แสงนีออนในเยาวราชยามดึก',
    stops: [
      { id: 'bk1', name: 'ร้านกาแฟ Ong Ang', time: '16:00', category: 'Coffee', mood: 'Chill', distance: 'Start', rating: 4.3, reviews: 560, description: 'คาเฟ่ริมคลองโอ่งอ่าง บรรยากาศวินเทจ', highlights: ['canal view', 'vintage vibe'], openingHours: '10:00 – 20:00', crowdLevel: 'Quiet', imageQuery: 'coffee shop' },
      { id: 'bk2', name: 'วัดไตรมิตร', time: '17:00', category: 'Temple', mood: 'Golden', distance: '0.8 km', rating: 4.7, reviews: 4500, description: 'พระพุทธรูปทองคำแท้องค์ใหญ่ที่สุดในโลก', highlights: ['golden Buddha', 'museum'], openingHours: '08:00 – 17:00', crowdLevel: 'Moderate', imageQuery: 'thai temple' },
      { id: 'bk3', name: 'เยาวราช Street Food', time: '18:30', category: 'Food', mood: 'Electric', distance: '0.5 km', rating: 4.8, reviews: 9800, description: 'สตรีทฟู้ดเยาวราช หอยทอด ก๋วยเตี๋ยว ติ่มซำ', highlights: ['street food heaven', 'seafood'], openingHours: '17:00 – 01:00', crowdLevel: 'Busy', imageQuery: 'night market' },
      { id: 'bk4', name: 'ถนนนางเลิ้ง', time: '20:00', category: 'Heritage', mood: 'Nostalgic', distance: '1.5 km', rating: 4.2, reviews: 340, description: 'ย่านเก่าแก่ มีมนต์เสน่ห์ของกรุงเทพยุคเก่า', highlights: ['old Bangkok', 'hidden gem'], openingHours: 'Open 24h', crowdLevel: 'Quiet', imageQuery: 'heritage teak house' },
      { id: 'bk5', name: 'Sky Bar ริมแม่น้ำ', time: '21:00', category: 'Viewpoint', mood: 'Glamorous', distance: '2.4 km', rating: 4.6, reviews: 2300, description: 'รูฟท็อปบาร์ชมวิวแม่น้ำเจ้าพระยา', highlights: ['panorama', 'cocktails'], openingHours: '17:00 – 01:00', crowdLevel: 'Moderate', imageQuery: 'sunset bridge' },
    ],
  },
  // Phuket
  {
    id: 'r5', name: 'Phuket Old Town Wander', concept: 'Sino-Portuguese charm, street art, and the best local food in Phuket Town.', city: 'Phuket', date: today, totalDistance: '6.8 km', momentOfDay: 'Golden light on Thalang Road\'s colorful shophouses.',
    stops: [
      { id: 'pk1', name: 'Bookhemian Café', time: '09:00', category: 'Coffee', mood: 'Literary', distance: 'Start', rating: 4.5, reviews: 780, description: 'Book café in a restored Sino-Portuguese building.', highlights: ['books & coffee', 'heritage building'], openingHours: '08:00 – 18:00', crowdLevel: 'Quiet', imageQuery: 'coffee shop' },
      { id: 'pk2', name: 'Thalang Road', time: '10:00', category: 'Heritage', mood: 'Colorful', distance: '0.5 km', rating: 4.6, reviews: 3200, description: 'The most photographed street in Phuket Old Town.', highlights: ['colorful facades', 'street art'], openingHours: 'Open 24h', crowdLevel: 'Moderate', imageQuery: 'walking street market' },
      { id: 'pk3', name: 'Jui Tui Shrine', time: '11:00', category: 'Temple', mood: 'Sacred', distance: '0.3 km', rating: 4.4, reviews: 1560, description: 'Important Chinese shrine with vibrant décor.', highlights: ['Chinese architecture', 'vegetarian festival'], openingHours: '06:00 – 18:00', crowdLevel: 'Quiet', imageQuery: 'thai temple' },
      { id: 'pk4', name: 'มี่เกียง (Mee Sapam)', time: '12:30', category: 'Food', mood: 'Local', distance: '1.2 km', rating: 4.7, reviews: 2100, description: 'หมี่ฮกเกี้ยนภูเก็ต สูตรดั้งเดิม', highlights: ['Hokkien noodle', 'local legend'], openingHours: '10:00 – 15:00', crowdLevel: 'Busy', imageQuery: 'riverside restaurant' },
      { id: 'pk5', name: 'Rang Hill Viewpoint', time: '16:30', category: 'Viewpoint', mood: 'Panoramic', distance: '3.0 km', rating: 4.5, reviews: 4300, description: 'Panoramic view of Phuket Town and the sea.', highlights: ['360° view', 'sunset spot'], openingHours: 'Open 24h', crowdLevel: 'Moderate', imageQuery: 'sunset bridge' },
    ],
  },
  {
    id: 'r5b', name: 'Phuket Beach Hopper', concept: 'จากหาดกะตะ สู่หาดกะรน ลงท้ายที่พรอมเทพ — ภูเก็ตสายชิล', city: 'Phuket', date: today, totalDistance: '22 km', momentOfDay: 'พระอาทิตย์ตกที่แหลมพรหมเทพ',
    stops: [
      { id: 'pk6', name: 'Kata Beach Morning', time: '08:00', category: 'Viewpoint', mood: 'Fresh', distance: 'Start', rating: 4.6, reviews: 5600, description: 'เริ่มต้นเช้าที่หาดกะตา ทรายขาว น้ำใส', highlights: ['clear water', 'sunrise'], openingHours: 'Open 24h', crowdLevel: 'Quiet', imageQuery: 'sunset bridge' },
      { id: 'pk7', name: 'Karon Viewpoint', time: '10:00', category: 'Viewpoint', mood: 'Stunning', distance: '5.0 km', rating: 4.8, reviews: 7800, description: 'จุดชมวิว 3 หาด ที่สวยที่สุดในภูเก็ต', highlights: ['3-beach view', 'iconic'], openingHours: 'Open 24h', crowdLevel: 'Moderate', imageQuery: 'sunset bridge' },
      { id: 'pk8', name: 'ร้านอาหารริมหาด', time: '12:00', category: 'Food', mood: 'Relaxed', distance: '3.0 km', rating: 4.5, reviews: 1200, description: 'อาหารทะเลสดๆ ริมหาด', highlights: ['fresh seafood', 'beach view'], openingHours: '10:00 – 22:00', crowdLevel: 'Moderate', imageQuery: 'riverside restaurant' },
      { id: 'pk9', name: 'Big Buddha', time: '14:30', category: 'Temple', mood: 'Majestic', distance: '8.0 km', rating: 4.7, reviews: 9200, description: 'พระพุทธรูปหินอ่อนขาว สูง 45 เมตร', highlights: ['45m statue', 'panoramic view'], openingHours: '06:00 – 19:00', crowdLevel: 'Busy', imageQuery: 'thai temple' },
      { id: 'pk10', name: 'Promthep Cape', time: '17:30', category: 'Viewpoint', mood: 'Magical', distance: '6.0 km', rating: 4.9, reviews: 12000, description: 'จุดชมพระอาทิตย์ตกที่ดีที่สุดในภูเก็ต', highlights: ['best sunset', 'lighthouse'], openingHours: 'Open 24h', crowdLevel: 'Busy', imageQuery: 'sunset bridge' },
    ],
  },
  // Krabi
  {
    id: 'r4', name: 'Jungle Pulse Krabi', concept: 'From mangrove kayaking to cliff-top sunsets — feel the raw energy of Krabi\'s wild coast.', city: 'Krabi', date: today, totalDistance: '18.2 km', momentOfDay: 'Watching the Andaman Sea turn pink from the Tiger Cave summit.',
    stops: [
      { id: 'k1', name: 'Ao Nang Beach Morning', time: '07:30', category: 'Viewpoint', mood: 'Fresh', distance: 'Start', rating: 4.4, reviews: 4560, description: 'Sunrise walk along Ao Nang\'s golden sand beach.', highlights: ['sunrise views', 'limestone cliffs'], openingHours: 'Open 24h', crowdLevel: 'Quiet', imageQuery: 'sunset bridge' },
      { id: 'k2', name: 'Tiger Cave Temple', time: '09:00', category: 'Temple', mood: 'Epic', distance: '3.5 km', rating: 4.7, reviews: 7890, description: '1,237 steps to the summit for panoramic views.', highlights: ['1237 steps', 'panoramic views'], openingHours: '06:00 – 17:00', crowdLevel: 'Moderate', imageQuery: 'thai temple' },
      { id: 'k3', name: 'Krabi Town Walking Street', time: '11:30', category: 'Market', mood: 'Local', distance: '5.2 km', rating: 4.2, reviews: 1230, description: 'Weekend market with southern Thai cuisine.', highlights: ['southern food', 'local crafts'], openingHours: '09:00 – 15:00', crowdLevel: 'Moderate', imageQuery: 'walking street market' },
      { id: 'k4', name: 'Chao Fah Pier Seafood', time: '13:00', category: 'Food', mood: 'Savory', distance: '6.0 km', rating: 4.5, reviews: 2340, description: 'Fresh seafood cooked to order at the pier.', highlights: ['fresh catch', 'pier-side dining'], openingHours: '10:00 – 21:00', crowdLevel: 'Moderate', imageQuery: 'riverside restaurant' },
      { id: 'k5', name: 'Emerald Pool', time: '15:00', category: 'Nature', mood: 'Magical', distance: '8.5 km', rating: 4.8, reviews: 5670, description: 'Crystal-clear natural pool in the rainforest.', highlights: ['crystal water', 'jungle trail'], openingHours: '08:30 – 16:30', crowdLevel: 'Busy', imageQuery: 'ceramic art museum' },
      { id: 'k6', name: 'Railay Beach Sunset', time: '17:30', category: 'Viewpoint', mood: 'Breathtaking', distance: '10.0 km', rating: 4.9, reviews: 9870, description: 'Dramatic limestone cliffs and the most beautiful sunset.', highlights: ['limestone cliffs', 'golden sunset'], openingHours: 'Open 24h', crowdLevel: 'Moderate', imageQuery: 'sunset bridge' },
    ],
  },
  // Pai
  {
    id: 'r6', name: 'Pai Dreamy Valley', concept: 'เมืองเล็กในหุบเขา — สะพานประวัติศาสตร์ น้ำพุร้อน และท้องฟ้าเต็มดาว', city: 'Pai', date: today, totalDistance: '15 km', momentOfDay: 'พระอาทิตย์ตกที่หยุนไหล',
    stops: [
      { id: 'pa1', name: 'Pai Coffee House', time: '08:00', category: 'Coffee', mood: 'Chill', distance: 'Start', rating: 4.5, reviews: 670, description: 'คาเฟ่กลางทุ่งนา วิวภูเขา', highlights: ['mountain view', 'fresh air'], openingHours: '07:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'coffee shop' },
      { id: 'pa2', name: 'สะพานประวัติศาสตร์ปาย', time: '09:30', category: 'Heritage', mood: 'Historic', distance: '3.0 km', rating: 4.6, reviews: 5400, description: 'สะพานไม้ข้ามแม่น้ำปาย สร้างสมัยสงครามโลก', highlights: ['WWII bridge', 'photo spot'], openingHours: 'Open 24h', crowdLevel: 'Moderate', imageQuery: 'heritage teak house' },
      { id: 'pa3', name: 'น้ำพุร้อนท่าปาย', time: '11:00', category: 'Nature', mood: 'Relaxing', distance: '4.0 km', rating: 4.4, reviews: 2300, description: 'น้ำพุร้อนธรรมชาติในป่า ต้มไข่ได้', highlights: ['hot spring', 'egg boiling'], openingHours: '07:00 – 18:00', crowdLevel: 'Moderate', imageQuery: 'ceramic art museum' },
      { id: 'pa4', name: 'ร้านอาหารริมน้ำ', time: '12:30', category: 'Food', mood: 'Peaceful', distance: '3.0 km', rating: 4.5, reviews: 890, description: 'อาหารเหนือแท้ ริมแม่น้ำปาย', highlights: ['northern Thai food', 'river view'], openingHours: '10:00 – 21:00', crowdLevel: 'Quiet', imageQuery: 'riverside restaurant' },
      { id: 'pa5', name: 'หยุนไหล Viewpoint', time: '16:30', category: 'Viewpoint', mood: 'Epic', distance: '5.0 km', rating: 4.8, reviews: 7600, description: 'จุดชมวิวทะเลหมอก 360 องศา', highlights: ['sea of mist', '360° view'], openingHours: 'Open 24h', crowdLevel: 'Busy', imageQuery: 'sunset bridge' },
    ],
  },
  // Ayutthaya
  {
    id: 'r7', name: 'Ayutthaya Ancient Capital', concept: 'เมืองมรดกโลก — โบราณสถาน ตลาดน้ำ และวิถีชีวิตริมแม่น้ำ', city: 'Ayutthaya', date: today, totalDistance: '11 km', momentOfDay: 'แสงสีทองบนปรางค์วัดมหาธาตุ',
    stops: [
      { id: 'ay1', name: 'คาเฟ่บ้านเก่า', time: '08:30', category: 'Coffee', mood: 'Vintage', distance: 'Start', rating: 4.4, reviews: 450, description: 'คาเฟ่ในบ้านไม้เก่า สไตล์อยุธยา', highlights: ['vintage house', 'local coffee'], openingHours: '08:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'coffee shop' },
      { id: 'ay2', name: 'วัดมหาธาตุ', time: '09:30', category: 'Temple', mood: 'Awe-inspiring', distance: '1.5 km', rating: 4.8, reviews: 12000, description: 'เศียรพระในรากไม้ — ไอคอนอยุธยา', highlights: ['Buddha head in tree', 'UNESCO'], openingHours: '08:00 – 18:00', crowdLevel: 'Busy', imageQuery: 'thai temple' },
      { id: 'ay3', name: 'วัดราชบูรณะ', time: '11:00', category: 'Temple', mood: 'Mysterious', distance: '0.5 km', rating: 4.6, reviews: 4500, description: 'ปรางค์สูงตระหง่าน มีห้องใต้ดินลับ', highlights: ['underground crypt', 'tall prang'], openingHours: '08:00 – 18:00', crowdLevel: 'Moderate', imageQuery: 'thai temple' },
      { id: 'ay4', name: 'โรตีสายไหม', time: '12:00', category: 'Food', mood: 'Sweet', distance: '1.0 km', rating: 4.7, reviews: 8900, description: 'โรตีสายไหมอยุธยา ของฝากชื่อดัง', highlights: ['cotton candy roti', 'iconic snack'], openingHours: '08:00 – 17:00', crowdLevel: 'Busy', imageQuery: 'walking street market' },
      { id: 'ay5', name: 'ตลาดน้ำอโยธยา', time: '14:00', category: 'Market', mood: 'Lively', distance: '4.0 km', rating: 4.3, reviews: 3200, description: 'ตลาดน้ำจำลองวิถีอยุธยาโบราณ', highlights: ['floating market', 'cultural shows'], openingHours: '09:00 – 18:00', crowdLevel: 'Busy', imageQuery: 'walking street market' },
      { id: 'ay6', name: 'วัดไชยวัฒนาราม', time: '16:30', category: 'Temple', mood: 'Majestic', distance: '4.0 km', rating: 4.9, reviews: 9500, description: 'วัดที่สวยที่สุดในอยุธยา ยามพระอาทิตย์ตก', highlights: ['best sunset', 'Khmer style'], openingHours: '08:00 – 18:00', crowdLevel: 'Moderate', imageQuery: 'thai temple' },
    ],
  },
  {
    id: 'r7b', name: 'Ayutthaya by Bike', concept: 'ปั่นจักรยานรอบเกาะเมือง — วัด ตลาด และมรดกโลก', city: 'Ayutthaya', date: today, totalDistance: '14 km', momentOfDay: 'ปั่นผ่านวัดเก่ายามบ่าย',
    stops: [
      { id: 'ayb1', name: 'ร้านปั่นจักรยาน', time: '08:00', category: 'Culture', mood: 'Active', distance: 'Start', rating: 4.3, reviews: 560, description: 'เช่าจักรยานและรับแผนที่เที่ยว', highlights: ['bike rental', 'free map'], openingHours: '07:00 – 19:00', crowdLevel: 'Quiet', imageQuery: 'walking street market' },
      { id: 'ayb2', name: 'วัดพระศรีสรรเพชญ์', time: '09:30', category: 'Temple', mood: 'Grand', distance: '2.0 km', rating: 4.8, reviews: 7800, description: 'วัดหลวงในพระราชวังโบราณ', highlights: ['royal temple', '3 chedis'], openingHours: '08:00 – 18:00', crowdLevel: 'Moderate', imageQuery: 'thai temple' },
      { id: 'ayb3', name: 'ตลาดเจ้าพรหม', time: '11:30', category: 'Food', mood: 'Local', distance: '3.0 km', rating: 4.5, reviews: 2100, description: 'ตลาดท้องถิ่น ก๋วยเตี๋ยวเรือ ขนมไทย', highlights: ['boat noodles', 'Thai sweets'], openingHours: '06:00 – 14:00', crowdLevel: 'Busy', imageQuery: 'night market' },
      { id: 'ayb4', name: 'วัดหน้าพระเมรุ', time: '13:30', category: 'Temple', mood: 'Unique', distance: '3.5 km', rating: 4.6, reviews: 3400, description: 'วัดเดียวที่รอดจากสงคราม', highlights: ['survived wars', 'original murals'], openingHours: '08:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'thai temple' },
      { id: 'ayb5', name: 'ล่องเรือรอบเกาะ', time: '16:00', category: 'Viewpoint', mood: 'Scenic', distance: '5.5 km', rating: 4.7, reviews: 4300, description: 'ล่องเรือรอบเกาะเมือง ชมวัดจากริมน้ำ', highlights: ['river cruise', 'temple views'], openingHours: '09:00 – 17:00', crowdLevel: 'Moderate', imageQuery: 'sunset bridge' },
    ],
  },
];

export const mockRoute = allRoutes[0];

export const alternativeStops: RouteStop[] = [
  { id: 'alt1', name: 'The Terrace Bistro', time: '', category: 'Food', mood: 'Cozy', distance: '0.8 km', rating: 4.4, reviews: 456, description: 'A hidden rooftop bistro with panoramic mountain views.', highlights: ['mountain views', 'fusion menu', 'hidden gem'], openingHours: '11:00 – 22:00', crowdLevel: 'Quiet', imageQuery: 'rooftop bistro' },
  { id: 'alt2', name: 'Baan Sao Nak', time: '', category: 'Heritage', mood: 'Nostalgic', distance: '1.5 km', rating: 4.5, reviews: 890, description: 'A 100-year-old teak house with 116 pillars.', highlights: ['teak architecture', 'historical artifacts', 'guided tours'], openingHours: '10:00 – 17:00', crowdLevel: 'Quiet', imageQuery: 'heritage teak house' },
  { id: 'alt3', name: 'Night Bazaar Lampang', time: '', category: 'Market', mood: 'Lively', distance: '0.5 km', rating: 4.2, reviews: 1560, description: 'The vibrant evening market offering local street food and crafts.', highlights: ['street food', 'live music', 'local crafts'], openingHours: '17:00 – 22:00', crowdLevel: 'Busy', imageQuery: 'night market' },
];

export const pastRoutes: GeneratedRoute[] = [
  { ...allRoutes[2], id: 'p2', date: 'February 24, 2026', momentOfDay: 'Monks\' alms giving at dawn near Tha Phae Gate.' },
  { ...allRoutes[4], id: 'p3', date: 'February 10, 2026', momentOfDay: 'Rooftop cocktails overlooking the Chao Phraya at dusk.' },
];
