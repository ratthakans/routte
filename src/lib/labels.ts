import i18n from '@/i18n';

// Labels that arrive as English words from outside the app — Google place
// types, the engine's mood tags, its dayparts — shown to a Thai member. The
// tables cover what actually turns up in Chiang Mai routes; anything else
// falls back to the original, which beats a wrong translation.

const CATEGORY_TH: Record<string, string> = {
  'cafe': 'คาเฟ่', 'coffee shop': 'ร้านกาแฟ', 'coffee': 'กาแฟ', 'tea house': 'ร้านชา', 'bakery': 'เบเกอรี่',
  'restaurant': 'ร้านอาหาร', 'thai restaurant': 'ร้านอาหารไทย', 'noodle shop': 'ร้านก๋วยเตี๋ยว', 'street food': 'สตรีทฟู้ด',
  'food': 'ของกิน', 'dessert shop': 'ร้านของหวาน', 'ice cream shop': 'ร้านไอศกรีม', 'vegetarian restaurant': 'ร้านมังสวิรัติ',
  'bar': 'บาร์', 'pub': 'ผับ', 'cocktail bar': 'ค็อกเทลบาร์', 'wine bar': 'ไวน์บาร์', 'night club': 'ไนต์คลับ', 'live music venue': 'ร้านดนตรีสด',
  'buddhist temple': 'วัด', 'temple': 'วัด', 'place of worship': 'ศาสนสถาน', 'hindu temple': 'วัดฮินดู', 'church': 'โบสถ์', 'mosque': 'มัสยิด',
  'landmark': 'สถานที่สำคัญ', 'historical landmark': 'โบราณสถาน', 'monument': 'อนุสาวรีย์', 'museum': 'พิพิธภัณฑ์', 'art gallery': 'แกลเลอรี่', 'art shop': 'ร้านงานศิลป์',
  'market': 'ตลาด', 'night market': 'ตลาดกลางคืน', 'flea market': 'ตลาดนัด', 'shopping mall': 'ห้าง', 'bookshop': 'ร้านหนังสือ', 'book store': 'ร้านหนังสือ',
  'park': 'สวน', 'garden': 'สวน', 'botanical garden': 'สวนพฤกษศาสตร์', 'viewpoint': 'จุดชมวิว', 'scenic point': 'จุดชมวิว', 'waterfall': 'น้ำตก', 'lake': 'ทะเลสาบ', 'hiking area': 'เส้นทางเดินป่า',
  'tourist attraction': 'สถานที่ท่องเที่ยว', 'attraction': 'สถานที่ท่องเที่ยว', 'zoo': 'สวนสัตว์', 'spa': 'สปา', 'massage': 'ร้านนวด', 'wellness': 'สุขภาพ',
  'hotel': 'โรงแรม', 'hostel': 'โฮสเทล', 'craft': 'งานฝีมือ', 'craft shop': 'ร้านงานฝีมือ', 'craft studio': 'สตูดิโองานฝีมือ', 'pottery': 'เครื่องปั้นดินเผา', 'workshop': 'เวิร์กช็อป', 'cooking class': 'คลาสทำอาหาร',
  'commercial': 'ร้าน', 'public': 'สถานที่', 'culture': 'วัฒนธรรม', 'nature': 'ธรรมชาติ', 'night': 'กลางคืน', 'activity': 'กิจกรรม', 'activities': 'กิจกรรม', 'places': 'สถานที่',
};

const MOOD_TH: Record<string, string> = {
  warm: 'อบอุ่น', cozy: 'อบอุ่น', calm: 'สงบ', quiet: 'เงียบ', peaceful: 'สงบ', lively: 'คึกคัก', energetic: 'คึกคัก', vibrant: 'คึกคัก',
  curious: 'น่าค้นหา', playful: 'สนุก', romantic: 'โรแมนติก', reflective: 'ได้คิด', spiritual: 'สงบใจ', sacred: 'ศักดิ์สิทธิ์',
  local: 'แบบคนท้องถิ่น', authentic: 'ของแท้', hidden: 'ที่ลับ', scenic: 'วิวสวย', festive: 'รื่นเริง', relaxed: 'ผ่อนคลาย', chill: 'ชิล',
};

const DAYPART_TH: Record<string, string> = { morning: 'เช้า', afternoon: 'บ่าย', evening: 'เย็น', night: 'กลางคืน', sunset: 'พระอาทิตย์ตก' };

const isTh = () => (i18n.language || '').startsWith('th');
const norm = (s: string) => s.trim().toLowerCase().replace(/[_-]+/g, ' ');

export const categoryLabel = (raw?: string | null): string => {
  if (!raw) return '';
  if (!isTh()) return raw;
  const k = norm(raw);
  return CATEGORY_TH[k] ?? CATEGORY_TH[k.replace(/s$/, '')] ?? raw;
};

/** Mood tags are decoration; an untranslatable one is dropped rather than shown in English. */
export const moodLabel = (raw?: string | null): string => {
  if (!raw) return '';
  if (!isTh()) return raw;
  return MOOD_TH[norm(raw)] ?? '';
};

export const daypartLabel = (raw?: string | null): string => {
  if (!raw) return '';
  return isTh() ? (DAYPART_TH[norm(raw)] ?? raw) : raw;
};

/** The engine stamps the route with an en-US date string; show it in the member's language. */
export const routeDateLabel = (raw?: string | null): string => {
  const d = raw ? new Date(raw) : new Date();
  const ok = !Number.isNaN(d.getTime()) ? d : new Date();
  return ok.toLocaleDateString(isTh() ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
};

// Words a Thai member types for a kind of place, beyond the label itself.
const SEARCH_SYNONYMS: Array<[RegExp, string]> = [
  [/cafe|coffee|tea|bakery/, 'คาเฟ่ กาแฟ ร้านกาแฟ ชา ขนม'],
  [/restaurant|food|noodle|khao soi|street/, 'อาหาร ร้านอาหาร ของกิน ข้าว ก๋วยเตี๋ยว'],
  [/temple|worship|wat\b/, 'วัด ทำบุญ'],
  [/bar|pub|club|music/, 'บาร์ ร้านเหล้า ดนตรี กลางคืน'],
  [/market/, 'ตลาด ของฝาก'],
  [/gallery|art|museum|craft/, 'ศิลปะ แกลเลอรี่ งานฝีมือ พิพิธภัณฑ์'],
  [/park|garden|view|nature|waterfall|hiking/, 'ธรรมชาติ สวน วิว'],
  [/spa|massage|wellness/, 'สปา นวด'],
];

/** Everything a search box should match a category on, in both languages. */
export const categorySearchText = (raw?: string | null): string => {
  if (!raw) return '';
  const k = norm(raw);
  const th = CATEGORY_TH[k] ?? CATEGORY_TH[k.replace(/s$/, '')] ?? '';
  const syn = SEARCH_SYNONYMS.filter(([re]) => re.test(k)).map(([, w]) => w).join(' ');
  return `${raw} ${th} ${syn}`;
};

/** Minutes → "4h 15m" / "4 ชม. 15 นาที". */
export const durationLabel = (mins: number): string => {
  if (!mins || mins <= 0) return '—';
  const h = Math.floor(mins / 60), m = mins % 60;
  if (isTh()) return h ? `${h} ชม.${m ? ` ${m} นาที` : ''}` : `${m} นาที`;
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
};
