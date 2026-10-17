// Sample local stories (2026-10-17) — the prompt and the validator for
// curate-city mode 'samples'. Pure: no network, no Deno APIs, so
// sample.test.ts can run it directly.
//
// A sample shows the team, the launch audience and early users what a finished
// place looks like. It is NEVER the venue's words: it lives only in
// pois.source_data.sample_story (never the story/host/tip columns), the app
// shows it under a loud "Sample story · not from this place yet" label, and
// heard_stats / hasLocalKnowledge / ranking / the writing model never read it.
// So the text must be generic to the KIND of place: grounded only in the
// facts we hold (name, kind, area, hours, price level, Google types), with no
// names, years, prices, awards, specific dishes or claims about anyone's life.

export const SAMPLE_FIELDS = ['story', 'host_role', 'best_moment', 'order_this', 'insider_tip'] as const;
export type SampleField = typeof SAMPLE_FIELDS[number];
export type SampleText = Record<SampleField, string>;
export interface SampleStory extends SampleText {
  lang: { th: SampleText; en: SampleText };
  written_at: string;
  model: string;
  v: 1;
}

export interface SampleFacts {
  name: string;
  name_th?: string | null;
  kind_en: string;
  kind_th: string;
  category?: string | null;
  area?: string | null;
  hours?: string | null;
  price?: string | null;
  types?: string[];
}

// Character caps per language (Thai has no sentence punctuation to count).
const MAX = {
  en: { story: 320, host_role: 60, best_moment: 160, order_this: 160, insider_tip: 180 },
  th: { story: 260, host_role: 50, best_moment: 130, order_this: 130, insider_tip: 150 },
} as const;
const REQUIRED: SampleField[] = ['story', 'host_role'];

export const SAMPLE_SYSTEM = `You write SAMPLE local stories for Routte, a Chiang Mai day-planning app.
Routte's promise: every word describing a place comes from a local. These samples are NOT that — the app shows them under a loud label "Sample story · not from this place yet" so the team and early users can imagine what a finished place will look like once the team has visited and listened.
So write the KIND of thing a local at this KIND of place might say — never facts about this particular venue that you do not know.

Hard rules (a violation means the sample is thrown away):
- No person names or nicknames, in either language. Refer to people only by role: "the owner", "the person at the counter", "a monk", "the stallholders"; in Thai เจ้าของร้าน, คนชงกาแฟ, แม่ค้า, พระ, คนในย่าน. Never ป้า/ลุง/พี่/คุณ/เจ๊/เฮีย + a name, and do not address the reader as คุณ.
- No numbers or digits at all (no years, ages, prices, counts, times, opening hours). No "since", "founded", "established", "generations", "decades", ตั้งแต่ปี, ก่อตั้ง, รุ่นที่.
- No specific dishes, drinks, products or prices unless generic to the category ("a house blend", "the noodle of the day", "whatever came in fresh", "a small handmade piece").
- No awards, rankings, "best", "famous", "legendary", "must-try", ที่สุด, ห้ามพลาด, ขึ้นชื่อ. No claims about the owner's life, family or history. No health, safety or medical claims.
- Only use the facts given (name, kind, area, hours, price level, types). If a fact is not given, do not imply it.
- Short and plain, the way a person talks: story at most 2 sentences; every other field 1 sentence. Thai must be natural spoken Thai (ภาษาพูดที่เป็นธรรมชาติ), not a translation of the English.
- order_this: for a café/restaurant/bar/shop, something generic to order or pick; for a temple, park, museum, market or viewpoint, what to do instead. May be "" if nothing fits.

Output strict JSON with exactly this shape:
{"en":{"story":"","host_role":"","best_moment":"","order_this":"","insider_tip":""},"th":{"story":"","host_role":"","best_moment":"","order_this":"","insider_tip":""}}
host_role is the role of the imagined teller ("the person behind the counter" / "คนชงกาแฟ").`;

export function sampleUserPrompt(f: SampleFacts, problems: string[] = []): string {
  const lines = [
    `Place: ${f.name}${f.name_th && f.name_th !== f.name ? ` (${f.name_th})` : ''}`,
    `Kind: ${f.kind_en} / ${f.kind_th}${f.category ? ` (listed as "${f.category}")` : ''}`,
    f.area ? `Area: ${f.area}, Chiang Mai` : 'Area: Chiang Mai',
    f.hours ? `Hours (context only — do not repeat them): ${f.hours}` : null,
    f.price ? `Price level: ${f.price}` : null,
    f.types?.length ? `Google types: ${f.types.join(', ')}` : null,
  ].filter(Boolean);
  const retry = problems.length
    ? `\n\nYour previous answer broke these rules: ${problems.slice(0, 6).join('; ')}. Write it again without them.`
    : '';
  return `${lines.join('\n')}\n\nWrite the sample in English and Thai.${retry}`;
}

// ---- validation ------------------------------------------------------------

const DIGITS = /[0-9๐-๙]/;
const MONEY = /฿|\bbaht\b|บาท/i;
const HISTORY = /\bsince\b|\bfounded\b|\bestablished\b|\best\.|\bgenerations?\b|\bdecades?\b|\bcentur(y|ies)\b|\byears? (ago|old)\b|ตั้งแต่ปี|ตั้งแต่สมัย|ก่อตั้ง|รุ่นที่|รุ่นพ่อ|รุ่นแม่|รุ่นปู่|รุ่นย่า|ทศวรรษ|ศตวรรษ|สืบทอด/i;
const HYPE = /\bbest\b|\bfamous\b|\blegendary\b|must[- ]?(try|see|visit)|\baward|michelin|\branked\b|ที่สุด|ห้ามพลาด|ขึ้นชื่อ|รางวัล|มิชลิน|ติดอันดับ|โด่งดัง/i;
const HEALTH = /\bhealth(y|ier)?\b|\bcures?\b|\bheal(s|ing)?\b|\bmedicin|\borganic\b|\bsafe\b|\bdetox|สุขภาพ|รักษาโรค|ปลอดภัย|ออร์แกนิก|ดีท็อกซ์|สมุนไพรรักษา/i;
// English: an honorific followed by a capitalised word.
const EN_HONORIFIC = /\b(Mr|Mrs|Ms|Miss|Mx|Dr|Khun|Uncle|Auntie|Aunty|Aunt|Grandma|Grandpa|Granny|Chef|Lung|Pa|Pi|Phi|P'|Jay|Je|Hia|Ajarn|Ajahn|Phra|Luang)\.?\s+[A-Z][a-z]+/;
// Thai: an honorific glued to anything but a role word / common verb.
// Not preceded by a consonant (น้า inside หน้า), not ป้าย / คุณภาพ / คุณค่า.
const TH_HONORIFIC = /(?<![ก-ฮ])(?:คุณ|ป้า|ลุง|น้า|ยาย|เจ๊|เฮีย|อาจารย์|เชฟ|นาย|นางสาว|น\.ส\.)(?!เจ้าของ|ย|ภาพ|ค่า|สมบัติ|ๆ|คน|ที่|ร้าน|แม่ค้า|พ่อค้า|ข้าง|เขา|ท่าน|ลูกค้า|เล่า|บอก|จะ|ก็|มัก|ชอบ|ลอง|มา|ไป|อยาก|นั่ง|สั่ง|เดิน|ได้|ควร|อาจ|เห็น|ถาม|เลือก|ขอ|แก|เอง|\s|$)[ก-ฮเ-ไ]/;
const TH_NAME_WORD = /ชื่อว่า|ชื่อเล่น|ชื่อจริง/;
// Capitalised words a sample may use mid-sentence without being a name.
const COMMON_CAPS = new Set([
  'I', 'Thai', 'Thailand', 'Lanna', 'Chiang', 'Mai', 'Northern', 'North', 'Burmese', 'Shan', 'Chinese', 'Japanese', 'Italian',
  'Western', 'Buddha', 'Buddhist', 'Buddhism', 'Wat', 'Doi', 'Suthep', 'Nimman', 'Nimmanhaemin', 'Old', 'City', 'Night', 'Bazaar',
  'Ping', 'River', 'Riverside', 'Santitham', 'Wua', 'Lai', 'Moat', 'Gate', 'Tha', 'Phae', 'Sunday', 'Saturday', 'Monday', 'Tuesday',
  'Wednesday', 'Thursday', 'Friday', 'Songkran', 'Loy', 'Krathong', 'Yi', 'Peng', 'Routte', 'OK', 'Google',
]);

const sentences = (s: string) => (s.match(/[.!?]+(?=\s|$)/g) || []).length || (s.trim() ? 1 : 0);

/** Capitalised words after the first word of each sentence, minus place-name tokens and common words. */
export function possibleNames(text: string, allow: string[] = []): string[] {
  const ok = new Set([...COMMON_CAPS, ...allow.flatMap((a) => a.split(/[^A-Za-z']+/)).filter(Boolean)]);
  const out: string[] = [];
  for (const sentence of text.split(/(?<=[.!?])\s+|[—–:;"“”()]/)) {
    const words = sentence.trim().split(/\s+/).slice(1);
    for (const w of words) {
      const m = w.match(/^([A-Z][a-z]+)(?:'s)?[,.!?]*$/);
      if (m && !ok.has(m[1])) out.push(m[1]);
    }
  }
  return out;
}

const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** Problems found in one field (empty when it passes). */
export function fieldProblems(lang: 'en' | 'th', field: SampleField, raw: string, allow: string[] = []): string[] {
  const p: string[] = [];
  const tag = `${lang}.${field}`;
  if (!raw) { if (REQUIRED.includes(field)) p.push(`${tag} is empty`); return p; }
  if (raw.length > MAX[lang][field]) p.push(`${tag} is too long`);
  // The place's own name may hold digits or words like "Best" — check the rest.
  let text = raw;
  for (const a of [...allow].filter((x) => x && x.trim().length >= 2).sort((x, y) => y.length - x.length)) {
    text = text.split(a.trim()).join(' ');
  }
  if (lang === 'en' && sentences(text) > (field === 'story' ? 2 : 1)) p.push(`${tag} has too many sentences`);
  if (DIGITS.test(text)) p.push(`${tag} contains digits`);
  if (MONEY.test(text)) p.push(`${tag} mentions a price`);
  if (HISTORY.test(text)) p.push(`${tag} claims history ("since"/founding/generations)`);
  if (HYPE.test(text)) p.push(`${tag} uses hype or awards`);
  if (HEALTH.test(text)) p.push(`${tag} makes a health or safety claim`);
  if (EN_HONORIFIC.test(text)) p.push(`${tag} names a person`);
  if (lang === 'th' && (TH_HONORIFIC.test(text) || TH_NAME_WORD.test(text))) p.push(`${tag} names a person`);
  if (lang === 'en') {
    const names = possibleNames(text, allow);
    if (names.length) p.push(`${tag} may name a person (${names.slice(0, 3).join(', ')})`);
  }
  return p;
}

/**
 * Check a model answer against the sample rules. `allow` = words that may be
 * capitalised mid-sentence (the place's own name and area).
 */
export function validateSample(raw: unknown, allow: string[] = []): { ok: true; value: { th: SampleText; en: SampleText } } | { ok: false; problems: string[] } {
  const r = (raw && typeof raw === 'object') ? raw as Record<string, unknown> : {};
  const problems: string[] = [];
  const out = { th: {} as SampleText, en: {} as SampleText };
  for (const lang of ['en', 'th'] as const) {
    const src = (r[lang] && typeof r[lang] === 'object') ? r[lang] as Record<string, unknown> : null;
    if (!src) { problems.push(`${lang} is missing`); continue; }
    for (const f of SAMPLE_FIELDS) {
      const text = clean(src[f]);
      problems.push(...fieldProblems(lang, f, text, allow));
      out[lang][f] = text;
    }
  }
  // Thai should be Thai.
  if (out.th.story && !/[ก-๙]/.test(out.th.story)) problems.push('th.story is not Thai');
  return problems.length ? { ok: false, problems } : { ok: true, value: out };
}

/** The stored object: English at the top level (the default), both languages under `lang`. */
export function toStored(v: { th: SampleText; en: SampleText }, model: string, at = new Date()): SampleStory {
  return { ...v.en, lang: { th: v.th, en: v.en }, written_at: at.toISOString(), model, v: 1 };
}
