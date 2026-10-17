// curate-city — turns a city's OSM candidates into Routte's own real places
// (the First 300 for Chiang Mai, decided 2026-10-17).
//
// POST { city: 'Chiang Mai', target: 300, batch: 10 } with x-maint-secret.
// Run every minute by the temporary cron `curate-chiang-mai` (migration
// 20261017090000); each call does at most `batch` places in ~90s and answers
// { done, processed, activated, remaining, pending, errors, calls }.
//
// Per place, in order:
//   1. pick — the best-scored OSM candidates, filling category quotas so the
//      300 is a mix (cafés, local food, markets, temples, crafts, museums,
//      parks, bars, viewpoints); spill over to the best of the rest when a
//      category runs out.
//   2. match — one Places (New) Text Search biased at the OSM point (a second
//      with the Thai name only if the first finds nothing). A match must be
//      within 150 m with a similar name; anything else is `unmatched` and stays
//      a candidate.
//   3. bar — operational, rating ≥ 4.0 from ≥ 15 reviews, has a photo. Below
//      it the engine's own quality gate (poi_quality < 25) would drop the
//      place anyway, so it is not activated.
//   4. interim text — one Claude call (Haiku) writes a facts-only note in Thai
//      and English into poi_writeups (source 'interim'); the engine uses it
//      only while the place has no local knowledge (see generate-route).
//   5. activate — place_id, rating, reviews, hours, photo, maps link;
//      curation_status 'ready', is_active true.
//
// Progress lives on the row itself (source_data.curate.status), so a re-run
// never redoes a place. One run at a time per city (curate_lease); when there
// is nothing left, curate_finish marks the run done and unschedules the cron.
// Cost guard: ≤ 2 Google calls per place, Claude calls capped at `target`
// across all runs (counted in curate_runs.stats).
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { hasSecret } from '../_shared/auth.ts';
import { gmapsFetch } from '../_shared/google-maps.ts';
import { aiJson } from '../_shared/anthropic.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// Same proxy the engine uses for Google photos: the key never reaches a client.
const PHOTO_PROXY = `${Deno.env.get('SUPABASE_URL')}/functions/v1/place-photo`;

// Cities this job knows. `prefix` matches pois.city the way the engine does.
const CITIES: Record<string, { label: string; prefix: string; center: { lat: number; lng: number }; maxKm: number }> = {
  'chiang mai': { label: 'Chiang Mai', prefix: 'Chiang Mai', center: { lat: 18.7883, lng: 98.9853 }, maxKm: 8 },
};

type Bucket = 'cafe' | 'food' | 'market' | 'temple' | 'craft' | 'museum' | 'nature' | 'nightlife' | 'viewpoint';
// Shares of a 300-place city. Scaled to `target`; a bucket that runs out of
// good candidates spills its places to the best of the rest.
const QUOTA_300: Record<Bucket, number> = {
  cafe: 66, food: 73, market: 18, temple: 45, craft: 22, museum: 22, nature: 13, nightlife: 38, viewpoint: 3,
};
const KIND: Record<Bucket, { en: string; th: string }> = {
  cafe: { en: 'Café', th: 'คาเฟ่' },
  food: { en: 'Restaurant', th: 'ร้านอาหาร' },
  market: { en: 'Market', th: 'ตลาด' },
  temple: { en: 'Temple', th: 'วัด' },
  craft: { en: 'Shop', th: 'ร้าน' },
  museum: { en: 'Museum and gallery', th: 'พิพิธภัณฑ์และแกลเลอรี' },
  nature: { en: 'Park', th: 'สวนสาธารณะ' },
  nightlife: { en: 'Bar', th: 'บาร์' },
  viewpoint: { en: 'Viewpoint', th: 'จุดชมวิว' },
};

// OSM category labels as poi-import wrote them ("Cafe", "Restaurant · thai"…).
// Restaurant first: "Restaurant · barbecue" is food, not a bar.
function bucketOf(category: string): Bucket | null {
  const c = (category || '').toLowerCase();
  if (/^restaurant/.test(c)) return 'food';
  if (/cafe|coffee|tea house|ice cream|bakery/.test(c)) return 'cafe';
  if (/market/.test(c)) return 'market';
  if (/temple|shrine/.test(c)) return 'temple';
  if (/book|art shop|craft|shop/.test(c)) return 'craft';
  if (/museum|gallery|public art|attraction/.test(c)) return 'museum';
  if (/park|garden/.test(c)) return 'nature';
  if (/\bbar\b|pub|club/.test(c)) return 'nightlife';
  if (/viewpoint/.test(c)) return 'viewpoint';
  return null;
}

const metersBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

// deno-lint-ignore no-explicit-any
type Row = any;
// deno-lint-ignore no-explicit-any
type Place = any;

const curateOf = (r: Row): Record<string, unknown> => (r?.source_data && typeof r.source_data === 'object' && r.source_data.curate) || {};

/** How good a candidate looks before any paid call: names, OSM detail, centrality. */
function score(r: Row, center: { lat: number; lng: number }): number {
  const sd = (r.source_data && typeof r.source_data === 'object') ? r.source_data : {};
  const name = String(r.name || '').trim();
  let s = 0;
  if (r.name_th) s += 2;
  if (/[A-Za-z]{3}/.test(name)) s += 2;
  if (name.length < 3 || /^(cafe|coffee|restaurant|bar|ร้าน\S{0,3})$/i.test(name)) s -= 4;
  for (const v of [r.website, r.phone, sd.opening_hours, sd.street, sd.cuisine, r.district]) if (v) s += 1;
  // A place a walk can reach from the old city is worth more to a day.
  const km = metersBetween(center, { lat: r.lat, lng: r.lng }) / 1000;
  s -= Math.max(0, km - 2) * 0.75;
  return s;
}

// ---------- Google: one Text Search, biased at the OSM point ----------
const FIELDS = [
  'places.id', 'places.displayName', 'places.location', 'places.rating', 'places.userRatingCount',
  'places.primaryType', 'places.types', 'places.regularOpeningHours', 'places.priceLevel', 'places.photos',
  'places.businessStatus', 'places.googleMapsUri', 'places.formattedAddress',
].join(',');

async function searchText(q: string, at: { lat: number; lng: number }): Promise<Place[]> {
  const res = await gmapsFetch('/places/v1/places:searchText', {
    method: 'POST',
    headers: { 'X-Goog-FieldMask': FIELDS },
    body: JSON.stringify({
      textQuery: q,
      locationBias: { circle: { center: { latitude: at.lat, longitude: at.lng }, radius: 300 } },
      maxResultCount: 5,
      languageCode: 'en',
      regionCode: 'TH',
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`places ${res.status}: ${JSON.stringify(data).slice(0, 160)}`);
  return Array.isArray(data?.places) ? data.places : [];
}

const norm = (s: string) => (s || '').toLowerCase().normalize('NFKC').replace(/[\p{P}\p{S}\s]+/gu, '');
function similarity(a: string, b: string): number {
  const x = norm(a), y = norm(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length >= 4 && y.length >= 4 && (x.includes(y) || y.includes(x))) return 0.9;
  const grams = (s: string) => { const c = [...s]; const g = new Set<string>(); for (let i = 0; i < c.length - 1; i++) g.add(c[i] + c[i + 1]); return g; };
  const A = grams(x), B = grams(y);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const g of A) if (B.has(g)) inter++;
  return (2 * inter) / (A.size + B.size);
}

/** The closest result within 150 m whose name is reasonably the same place. */
function bestMatch(r: Row, places: Place[]): { place: Place; dist: number; sim: number } | null {
  const names = [r.name, r.name_th, r.source_data?.osm_name].filter(Boolean) as string[];
  let best: { place: Place; dist: number; sim: number } | null = null;
  for (const p of places) {
    const lat = p?.location?.latitude, lng = p?.location?.longitude;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    const dist = metersBetween({ lat: r.lat, lng: r.lng }, { lat, lng });
    if (dist > 150) continue;
    const sim = Math.max(...names.map((n) => similarity(n, p?.displayName?.text || '')));
    if (sim < 0.5) continue;
    if (!best || sim > best.sim || (sim === best.sim && dist < best.dist)) best = { place: p, dist, sim };
  }
  return best;
}

// Google's opening periods → the engine's format ("Mon-Fri 09:00-17:00; Sat 10:00-14:00"),
// which parseOpenStatus() in _shared/rate-limit.ts reads.
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const two = (n: unknown) => String(Number(n) || 0).padStart(2, '0');
function hoursFrom(oh: Place): string | null {
  const periods = Array.isArray(oh?.periods) ? oh.periods : [];
  if (!periods.length) return null;
  if (periods.length === 1 && periods[0]?.open && !periods[0]?.close) return '24 hours';
  const byDay: string[][] = [[], [], [], [], [], [], []];
  for (const p of periods) {
    const o = p?.open, c = p?.close;
    if (!o || !c || typeof o.day !== 'number' || o.day < 0 || o.day > 6) continue;
    byDay[o.day].push(`${two(o.hour)}:${two(o.minute)}-${two(c.hour)}:${two(c.minute)}`);
  }
  const order = [1, 2, 3, 4, 5, 6, 0];
  const blocks: string[] = [];
  for (let i = 0; i < 7;) {
    const d = order[i];
    const key = byDay[d].join(',');
    if (!key) { i++; continue; }
    let j = i;
    while (j + 1 < 7 && byDay[order[j + 1]].join(',') === key) j++;
    const days = i === j ? DAY[d] : `${DAY[d]}-${DAY[order[j]]}`;
    for (const range of byDay[d]) blocks.push(`${days} ${range}`);
    i = j + 1;
  }
  return blocks.join('; ') || null;
}

const PRICE: Record<string, { range: string; en: string }> = {
  PRICE_LEVEL_FREE: { range: '', en: 'free' },
  PRICE_LEVEL_INEXPENSIVE: { range: '฿', en: 'inexpensive' },
  PRICE_LEVEL_MODERATE: { range: '฿฿', en: 'moderate' },
  PRICE_LEVEL_EXPENSIVE: { range: '฿฿฿', en: 'expensive' },
  PRICE_LEVEL_VERY_EXPENSIVE: { range: '฿฿฿฿', en: 'very expensive' },
};
const GENERIC_TYPES = new Set(['point_of_interest', 'establishment', 'food', 'store', 'premise', 'tourist_attraction']);

// ---------- Interim text: facts only ----------
// Anything that sounds like knowing the place. Both the prompt and this check
// forbid it; a field that slips through is replaced by a plain template.
const BANNED = /\b(best|finest|famous|popular|hidden|gem|authentic|must|iconic|legendary|oldest|cosy|cozy|charming|beautiful|stunning|delicious|amazing|perfect|favourite|favorite|locals?|tourists?|vibrant|unique|renowned|since \d{4}|family[- ]run|owner|chef)\b|!|ดีที่สุด|ชื่อดัง|ขึ้นชื่อ|ลับ|ต้องห้ามพลาด|อร่อย|บรรยากาศดี|คนท้องถิ่น|เก่าแก่|ยอดนิยม|สวยงาม|เจ้าของ|ดั้งเดิม/i;

const SYSTEM = `You write short, plain notes about one place for Routte, a day planner, in Thai and in English.

You are given FACTS. Write only what the facts say — nothing you know or guess about the place.

Hard rules:
- Use only: the name, the kind of place, the area, the opening hours, the price level and the listed place types.
- No history, years, founders, owners, families, chefs, recipes, dishes or menu items unless they appear in the facts.
- No opinions, praise or superlatives (best, famous, popular, hidden, authentic, must, cosy, beautiful, delicious, locals, tourists) and no Thai equivalents (ดีที่สุด, ชื่อดัง, ขึ้นชื่อ, ลับ, อร่อย, บรรยากาศดี, คนท้องถิ่น, เก่าแก่).
- No ratings, reviews, crowds or atmosphere. No exclamation marks.
- Thai is natural plain Thai, not a translation. Keep the place name exactly as given.

For each language:
- description: one plain sentence, at most 20 words — what kind of place it is and where.
- highlights: 2 or 3 short factual phrases (kind, area, hours or price), each at most 5 words.
- activity: one imperative phrase of at most 8 words that follows from the kind of place alone (e.g. "Stop for a coffee", "Walk the temple grounds").

Respond JSON: {"th":{"description":"...","highlights":["..."],"activity":"..."},"en":{"description":"...","highlights":["..."],"activity":"..."}}`;

type Text = { description: string; highlights: string[]; activity: string };

function template(bucket: Bucket, area: string | null, lang: 'th' | 'en'): Text {
  const k = KIND[bucket][lang];
  return lang === 'th'
    ? { description: area ? `${k}ในย่าน ${area} เชียงใหม่` : `${k}ในเชียงใหม่`, highlights: area ? [k, area] : [k], activity: '' }
    : { description: area ? `${k} in ${area}, Chiang Mai.` : `${k} in Chiang Mai.`, highlights: area ? [k, area] : [k], activity: '' };
}

function clean(raw: Place, bucket: Bucket, area: string | null, lang: 'th' | 'en'): Text {
  const fallback = template(bucket, area, lang);
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
  const ok = (v: string) => !!v && !BANNED.test(v);
  const description = str(raw?.description, 220);
  const activity = str(raw?.activity, 80);
  const highlights = (Array.isArray(raw?.highlights) ? raw.highlights : [])
    .map((h: unknown) => str(h, 40)).filter(ok).slice(0, 3);
  return {
    description: ok(description) ? description : fallback.description,
    highlights: highlights.length ? highlights : fallback.highlights,
    activity: ok(activity) ? activity : fallback.activity,
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (!hasSecret(req, 'x-maint-secret', 'PUSH_SECRET')) return new Response('forbidden', { status: 403, headers: corsHeaders });

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
  const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!SUPABASE_URL || !SERVICE_ROLE) return json({ error: 'service role missing' }, 500);
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

  const t0 = Date.now();
  const body = await req.json().catch(() => ({}));
  const cfg = CITIES[String(body?.city || '').trim().toLowerCase()];
  if (!cfg) return json({ error: 'unknown city' }, 400);
  const target = Math.max(1, Math.min(500, Number(body?.target) || 300));
  const batch = Math.max(1, Math.min(25, Number(body?.batch) || 10));

  // One run at a time per city: the cron fires every minute and a run can
  // take longer than that.
  const { data: lease, error: leaseErr } = await admin.rpc('curate_lease', { p_city: cfg.label, p_seconds: 150 });
  if (leaseErr) return json({ error: 'lease failed' }, 500);
  if (!lease) return json({ busy: true });
  if (lease.done) {
    // Already finished: hand the lease back (and make sure the cron is gone).
    await admin.rpc('curate_finish', { p_city: cfg.label, p_delta: {}, p_done: true });
    return json({ done: true, processed: 0, activated: 0, remaining: 0, errors: 0 });
  }
  const claudeUsed = Number(lease.stats?.claude) || 0;

  const delta: Record<string, number> = { google: 0, claude: 0, activated: 0, unmatched: 0, below_bar: 0, closed: 0, duplicate: 0, errors: 0, no_text: 0 };
  let done = false;
  let processed = 0;
  let activatedTotal = 0;
  let pending = 0;

  try {
    const { data: rows, error } = await admin.from('pois')
      .select('id,name,name_th,category,type,district,address,lat,lng,website,phone,opening_hours,price_range,source_data,curation_status,is_active')
      .eq('source', 'osm').ilike('city', `${cfg.prefix}%`);
    if (error) throw new Error(`pois read: ${error.message}`);
    const all = (rows || []) as Row[];

    const quota = Object.fromEntries(
      (Object.keys(QUOTA_300) as Bucket[]).map((b) => [b, Math.round((QUOTA_300[b] * target) / 300)]),
    ) as Record<Bucket, number>;
    const have: Record<string, number> = {};
    for (const r of all) {
      if (curateOf(r).status !== 'activated') continue;
      activatedTotal++;
      const b = bucketOf(r.category);
      if (b) have[b] = (have[b] || 0) + 1;
    }

    // Still to try: a candidate with no outcome yet, or one whose last try
    // failed for a reason that may pass (two attempts at most).
    const open = all.filter((r) => {
      if (r.is_active || r.curation_status !== 'candidate') return false;
      if (typeof r.lat !== 'number' || typeof r.lng !== 'number') return false;
      if (metersBetween(cfg.center, { lat: r.lat, lng: r.lng }) > cfg.maxKm * 1000) return false;
      if (!bucketOf(r.category)) return false;
      const c = curateOf(r);
      return !c.status || (c.status === 'error' && (Number(c.attempts) || 0) < 2);
    }).map((r) => ({ r, b: bucketOf(r.category) as Bucket, s: score(r, cfg.center) }))
      .sort((a, b) => b.s - a.s);
    pending = open.length;

    const room = Math.max(0, target - activatedTotal);
    const take = Math.min(batch, room);
    // Fill the bucket furthest behind its quota first, one place at a time.
    const picked: typeof open = [];
    const taken = new Set<string>();
    const inBatch: Record<string, number> = {};
    while (picked.length < take) {
      let bestB: Bucket | null = null;
      let bestGap = 0;
      for (const b of Object.keys(quota) as Bucket[]) {
        const gap = (quota[b] - (have[b] || 0) - (inBatch[b] || 0)) / Math.max(1, quota[b]);
        if (gap > bestGap && open.some((x) => x.b === b && !taken.has(x.r.id))) { bestGap = gap; bestB = b; }
      }
      // Every quota met or out of candidates: the best of the rest.
      const next = open.find((x) => !taken.has(x.r.id) && (!bestB || x.b === bestB));
      if (!next) break;
      picked.push(next);
      taken.add(next.r.id);
      inBatch[next.b] = (inBatch[next.b] || 0) + 1;
    }
    done = room === 0 || picked.length === 0;

    let claudeLeft = Math.max(0, target - claudeUsed);
    const mark = async (r: Row, curate: Record<string, unknown>, patch: Record<string, unknown> = {}) => {
      const sd = (r.source_data && typeof r.source_data === 'object') ? r.source_data : {};
      const { error: upErr } = await admin.from('pois')
        .update({ ...patch, source_data: { ...sd, ...(patch.source_data as object || {}), curate: { ...curate, at: new Date().toISOString() } } })
        .eq('id', r.id);
      return upErr;
    };

    const one = async ({ r, b }: { r: Row; b: Bucket }) => {
      processed++;
      const attempts = (Number(curateOf(r).attempts) || 0) + 1;
      try {
        // ---- match ----
        let places = await searchText(`${r.name} ${cfg.label}`, r);
        delta.google++;
        let m = bestMatch(r, places);
        if (!m && r.name_th && r.name_th !== r.name) {
          places = await searchText(`${r.name_th} ${cfg.label}`, r);
          delta.google++;
          m = bestMatch(r, places);
        }
        if (!m) { delta.unmatched++; await mark(r, { status: 'unmatched', attempts }); return; }
        const p = m.place;
        const g = { id: p.id, dist: Math.round(m.dist), sim: Number(m.sim.toFixed(2)), rating: p.rating ?? null, reviews: p.userRatingCount ?? 0 };

        // ---- bar ----
        if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') {
          delta.closed++; await mark(r, { status: 'closed', attempts, google: g }); return;
        }
        const photo = Array.isArray(p.photos) && p.photos[0]?.name ? String(p.photos[0].name) : null;
        if ((p.rating ?? 0) < 4.0 || (p.userRatingCount ?? 0) < 15 || !photo || !/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(photo)) {
          delta.below_bar++; await mark(r, { status: 'below_bar', attempts, google: g }); return;
        }
        // Two OSM points can be one Google place (place_id is unique on pois).
        const { data: twin } = await admin.from('pois').select('id').eq('place_id', p.id).neq('id', r.id).limit(1);
        if (twin?.length) { delta.duplicate++; await mark(r, { status: 'duplicate', attempts, google: g }); return; }

        const hours = hoursFrom(p.regularOpeningHours);
        const price = p.priceLevel ? PRICE[p.priceLevel] : undefined;
        const types = (Array.isArray(p.types) ? p.types : []).filter((t: string) => !GENERIC_TYPES.has(t)).slice(0, 6);

        // ---- interim text (facts only) ----
        let wrote = 'skipped';
        if (claudeLeft > 0) {
          claudeLeft--;
          delta.claude++;
          const facts = {
            name: r.name,
            name_th: r.name_th || null,
            kind: r.category,
            cuisine: r.source_data?.cuisine || null,
            area: r.district || null,
            city: cfg.label,
            opening_hours: hours || null,
            price_level: price?.en || null,
            place_types: types,
          };
          try {
            const out = await aiJson({ system: SYSTEM, user: `FACTS:\n${JSON.stringify(facts)}\n\nOutput strict JSON only.`, maxTokens: 700 });
            wrote = (await saveInterim(admin, r.id, { th: clean(out?.th, b, r.district, 'th'), en: clean(out?.en, b, r.district, 'en') })) ? 'ok' : 'kept';
          } catch (e) {
            wrote = 'failed';
            console.warn(`[curate-city] text failed for ${r.id}: ${String(e).slice(0, 160)}`);
          }
        }
        if (wrote !== 'ok' && wrote !== 'kept') delta.no_text++;

        // ---- activate ----
        const upErr = await mark(r, { status: 'activated', attempts, text: wrote, google: g }, {
          place_id: p.id,
          rating: p.rating,
          reviews: p.userRatingCount ?? 0,
          opening_hours: hours ?? r.opening_hours ?? null,
          photo_url: `${PHOTO_PROXY}?name=${encodeURIComponent(photo)}&w=800`,
          google_maps_url: p.googleMapsUri || null,
          address: r.address || p.formattedAddress || null,
          price_range: r.price_range || price?.range || null,
          curation_status: 'ready',
          is_active: true,
          curated_at: new Date().toISOString(),
          source_data: {
            google: { primary_type: p.primaryType || null, types, price_level: p.priceLevel || null, photo: photo, hours: p.regularOpeningHours?.weekdayDescriptions || null },
          },
        });
        if (upErr) {
          // 23505: another candidate took this place_id between the check and now.
          if ((upErr as { code?: string }).code === '23505') { delta.duplicate++; await mark(r, { status: 'duplicate', attempts, google: g }); return; }
          throw new Error(`activate: ${upErr.message}`);
        }
        delta.activated++;
      } catch (e) {
        delta.errors++;
        console.error(`[curate-city] ${r.id} failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
        await mark(r, { status: 'error', attempts }).catch(() => null);
      }
    };

    // A few at a time; stop starting new places after ~90s.
    const queue = [...picked];
    await Promise.all(Array.from({ length: Math.min(5, queue.length) }, async () => {
      while (queue.length && Date.now() - t0 < 90_000) await one(queue.shift()!);
    }));
  } catch (e) {
    console.error(`[curate-city] run failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    delta.errors++;
  } finally {
    await admin.rpc('curate_finish', { p_city: cfg.label, p_delta: delta, p_done: done });
  }

  const activated = activatedTotal + delta.activated;
  console.log(`[curate-city] ${cfg.label} processed=${processed} +${delta.activated} total=${activated}/${target} google=${delta.google} claude=${delta.claude} (claude all runs ${claudeUsed + delta.claude}) unmatched=${delta.unmatched} below_bar=${delta.below_bar} errors=${delta.errors} done=${done} ${Date.now() - t0}ms`);
  return json({
    done,
    processed,
    activated,
    remaining: Math.max(0, target - activated),
    pending: Math.max(0, pending - processed),
    errors: delta.errors,
    calls: { google: delta.google, claude: delta.claude },
    outcomes: delta,
  });
});

/**
 * Writes the interim text for both languages, never over words a person or the
 * engine wrote: only where there is no row yet or the row is itself an
 * unlocked interim note. `basis` 'interim:v1' can never equal the engine's
 * fingerprint, so once a local's story exists the engine writes the place
 * again and replaces this row (source 'engine').
 */
// deno-lint-ignore no-explicit-any
async function saveInterim(admin: any, poiId: string, text: { th: Text; en: Text }): Promise<boolean> {
  const { data: existing } = await admin.from('poi_writeups').select('lang,source,locked').eq('poi_id', poiId);
  const blocked = new Set(((existing || []) as Array<{ lang: string; source: string; locked: boolean }>)
    .filter((w) => w.locked || w.source !== 'interim').map((w) => w.lang));
  const now = new Date().toISOString();
  const rows = (['th', 'en'] as const).filter((l) => !blocked.has(l)).map((lang) => ({
    poi_id: poiId,
    lang,
    description: text[lang].description || null,
    highlights: text[lang].highlights,
    activity: text[lang].activity || null,
    source: 'interim',
    locked: false,
    basis: 'interim:v1',
    updated_at: now,
  }));
  if (!rows.length) return false;
  const { error } = await admin.from('poi_writeups').upsert(rows, { onConflict: 'poi_id,lang' });
  if (error) throw new Error(`writeups: ${error.message}`);
  return true;
}
