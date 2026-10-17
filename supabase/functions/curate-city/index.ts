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
//   4. interim facts — highlights built from the data alone (kind, area,
//      daily hours, price level) in Thai and English into poi_writeups
//      (source 'interim', description and activity null — no prose, no model
//      call since 2026-10-17); the app shows them as a facts card while the
//      place has no local knowledge (see generate-route).
//   5. activate — place_id, rating, reviews, hours, photo, maps link;
//      curation_status 'ready', is_active true.
//
// Progress lives on the row itself (source_data.curate.status), so a re-run
// never redoes a place. One run at a time per city (curate_lease); when there
// is nothing left, curate_finish marks the run done and unschedules the cron.
// Cost guard: ≤ 2 Google calls per place (counted in curate_runs.stats; the
// `claude` counter stays from the runs that still wrote prose).
//
// Two more modes (2026-10-17, migration 20261017150000):
//   mode 'discover' — top-up when the OSM pool is exhausted: Places (New) Text
//     Search inside the same 8 km circle for the buckets furthest behind their
//     quota, skip anything already in pois (place_id, or ≤ 60 m with a similar
//     name), the SAME bar and the SAME facts-only interim text, then insert
//     source 'google_import' rows. Stops at `target` active real places, when
//     its queries run out, or at `max_calls` Google calls over the whole top-up
//     (default 120). Run key '<City>:discover' in curate_runs; the temporary
//     cron curate-<city>-topup unschedules itself when done.
//   mode 'refresh' — Google's terms: no place content kept beyond 30 days
//     (place_id excepted). Re-fetches Place Details (minimal field mask) for
//     active real places whose source_data.google.fetched_at is missing or
//     older than 30 days, updates rating / reviews / hours / price / proxied
//     photo and the interim facts; permanently closed → inactive. Never
//     touches a local's story fields or a photo that is our own upload. Run
//     key '<City>:refresh'; daily cron refresh-<city>-places.
//
// mode 'samples' (2026-10-17, migration 20261017200000): one SAMPLE local
// story per active real place with no local story yet — what a finished place
// will look like, for the team, the launch audience and early users. Claude
// (Sonnet 5.5, one call per place, Thai + English as strict JSON, rules and
// validator in ./sample.ts; one retry with the problems fed back, else the
// place is skipped). Stored ONLY in pois.source_data.sample_story through
// curate_set_sample() — never the story/host/tip columns, never where a
// curator wrote anything — so heard_stats, hasLocalKnowledge, ranking and the
// writing model never see it. The app shows it under "Sample story · not from
// this place yet". ≤ 320 Claude calls over the whole run (`max_calls`). Run key
// '<City>:samples'; the temporary cron curate-<city>-samples unschedules
// itself when a run finds nothing left to write.
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { hasSecret } from '../_shared/auth.ts';
import { gmapsFetch } from '../_shared/google-maps.ts';
import { aiJson } from '../_shared/anthropic.ts';
import { SAMPLE_SYSTEM, sampleUserPrompt, toStored, validateSample } from './sample.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// Same proxy the engine uses for Google photos: the key never reaches a client.
const PHOTO_PROXY = `${Deno.env.get('SUPABASE_URL')}/functions/v1/place-photo`;

// Cities this job knows. `prefix` matches pois.city the way the engine does.
type City = { label: string; prefix: string; full: string; slug: string; center: { lat: number; lng: number }; maxKm: number };
const CITIES: Record<string, City> = {
  'chiang mai': { label: 'Chiang Mai', prefix: 'Chiang Mai', full: 'Chiang Mai, Thailand', slug: 'chiang-mai', center: { lat: 18.7883, lng: 98.9853 }, maxKm: 8 },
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

// ---------- Interim facts: no prose ----------
// "Every word describing a place comes from a local; if there's no local story
// Routte stays silent; we don't make stories up" (launch keynote, 2026-10-17).
// So an interim row carries no description and no activity — only highlights
// that are plain facts from the data (kind, area, opening hours, price level),
// built here without a model. The app shows them as a facts card with "no
// local story yet"; the engine never shows them to the writing model.
type Text = { description: null; highlights: string[]; activity: null };

/** "Mon-Sun 07:30-17:30" → "07:30-17:30 daily"; anything more varied is left out. */
function dailyHours(hours: string | null, lang: 'th' | 'en'): string | null {
  if (!hours) return null;
  if (hours === '24 hours') return lang === 'th' ? 'เปิด 24 ชั่วโมง' : 'Open 24 hours';
  const m = hours.match(/^Mon-Sun (\d{2}:\d{2}-\d{2}:\d{2})$/);
  if (!m) return null;
  return lang === 'th' ? `เปิดทุกวัน ${m[1]}` : `Open daily ${m[1]}`;
}

function factsText(bucket: Bucket, area: string | null, hours: string | null, priceRange: string | null, lang: 'th' | 'en'): Text {
  const highlights = [
    KIND[bucket][lang],
    area ? (lang === 'th' ? `ย่าน ${area}` : `${area} area`) : null,
    dailyHours(hours, lang),
    priceRange && /^฿{1,4}$/.test(priceRange) ? priceRange : null,
  ].filter(Boolean).map((h) => String(h).slice(0, 40)).slice(0, 4);
  return { description: null, highlights, activity: null };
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
  const mode = String(body?.mode || 'curate').trim().toLowerCase();
  // The refresh cron may omit the city: Chiang Mai is the only one so far.
  const cfg = CITIES[String(body?.city || (mode === 'refresh' ? 'Chiang Mai' : '')).trim().toLowerCase()];
  if (!cfg) return json({ error: 'unknown city' }, 400);
  if (mode === 'discover') return json(await discover(admin, cfg, body, t0));
  if (mode === 'refresh') return json(await refresh(admin, cfg, body, t0));
  if (mode === 'samples') return json(await samples(admin, cfg, body, t0));
  if (mode !== 'curate') return json({ error: 'unknown mode' }, 400);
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

        // ---- interim facts (no prose, no model call) ----
        let wrote = 'skipped';
        try {
          const priceRange = r.price_range || price?.range || null;
          wrote = (await saveInterim(admin, r.id, {
            th: factsText(b, r.district || null, hours, priceRange, 'th'),
            en: factsText(b, r.district || null, hours, priceRange, 'en'),
          })) ? 'ok' : 'kept';
        } catch (e) {
          wrote = 'failed';
          console.warn(`[curate-city] facts failed for ${r.id}: ${String(e).slice(0, 160)}`);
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
            google: { primary_type: p.primaryType || null, types, price_level: p.priceLevel || null, photo: photo, hours: p.regularOpeningHours?.weekdayDescriptions || null, fetched_at: new Date().toISOString() },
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
 * unlocked interim note. `basis` 'interim:v2' (v1: the AI-written notes before
 * 2026-10-17) can never equal the engine's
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
    description: null,
    highlights: text[lang].highlights,
    activity: null,
    source: 'interim',
    locked: false,
    basis: 'interim:v2',
    updated_at: now,
  }));
  if (!rows.length) return false;
  const { error } = await admin.from('poi_writeups').upsert(rows, { onConflict: 'poi_id,lang' });
  if (error) throw new Error(`writeups: ${error.message}`);
  return true;
}

// =====================================================================
// Shared by discover + refresh
// =====================================================================
const PHOTO_RE = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;
const proxyPhoto = (name: string) => `${PHOTO_PROXY}?name=${encodeURIComponent(name)}&w=800`;
/** Google's photo through our proxy (or none) — anything else is our own upload and stays. */
const isProxyPhoto = (url: unknown) => !url || String(url).includes('/functions/v1/place-photo');
const firstPhoto = (p: Place): string | null => {
  const n = Array.isArray(p?.photos) && p.photos[0]?.name ? String(p.photos[0].name) : null;
  return n && PHOTO_RE.test(n) ? n : null;
};
/** The activation bar, same as the OSM path. */
const passesBar = (p: Place) => (p.rating ?? 0) >= 4.0 && (p.userRatingCount ?? 0) >= 15 && !!firstPhoto(p);
const sdOf = (r: Row): Record<string, unknown> => (r?.source_data && typeof r.source_data === 'object') ? r.source_data : {};

// Same neighbourhood boxes as scripts/city-seed/osm-seed.mjs (first match wins).
const ZONES: Record<string, Array<[string, number, number, number, number]>> = {
  'Chiang Mai': [
    ['Nimman', 18.792, 18.806, 98.960, 98.976],
    ['Old City', 18.781, 18.796, 98.978, 98.998],
    ['Night Bazaar', 18.768, 18.785, 98.995, 99.005],
    ['Santitham', 18.796, 18.820, 98.976, 98.998],
    ['Riverside', 18.775, 18.810, 99.000, 99.020],
    ['Wua Lai', 18.762, 18.781, 98.975, 98.998],
    ['Suthep', 18.775, 18.812, 98.930, 98.960],
  ],
};
const zoneOf = (city: string, lat: number, lng: number) =>
  (ZONES[city] || []).find(([, a, b, c, d]) => lat >= a && lat < b && lng >= c && lng < d)?.[0] ?? null;

// deno-lint-ignore no-explicit-any
type Admin = any;

async function finishJob(admin: Admin, run: string, delta: Record<string, number>, done: boolean, job: string | null, state: Record<string, unknown>) {
  const { error } = await admin.rpc('curate_finish_job', { p_run: run, p_delta: delta, p_done: done, p_job: job, p_state: state });
  if (error) console.error(`[curate-city] finish ${run} failed: ${error.message}`);
}

/** Every place in the city (any status) — for counting and for "already known". */
async function cityPois(admin: Admin, cfg: City): Promise<Row[]> {
  const { data, error } = await admin.from('pois')
    .select('id,name,name_th,category,district,lat,lng,place_id,photo_url,price_range,opening_hours,source,source_data,is_active,curation_status')
    .ilike('city', `${cfg.prefix}%`).range(0, 9999);
  if (error) throw new Error(`pois read: ${error.message}`);
  return (data || []) as Row[];
}
/** Active real = what heard_stats() counts: active, not a sample. */
const isActiveReal = (r: Row) => r.is_active && r.source !== 'demo';

// =====================================================================
// mode 'discover' — top up short buckets from Google Text Search
// =====================================================================
type Discover = Exclude<Bucket, 'cafe' | 'food' | 'temple'>;
// Bucket → the Google types a result must carry to count for it.
const ALLOWED: Record<Discover, Set<string>> = {
  nightlife: new Set(['bar', 'pub', 'night_club', 'cocktail_bar', 'wine_bar', 'lounge_bar', 'sports_bar', 'brewpub', 'brewery', 'beer_garden', 'irish_pub', 'bar_and_grill', 'live_music_venue']),
  market: new Set(['market', 'farmers_market', 'flea_market']),
  museum: new Set(['museum', 'art_gallery', 'art_museum', 'history_museum', 'cultural_center', 'cultural_landmark', 'historical_landmark', 'historical_place', 'monument']),
  craft: new Set(['art_studio', 'gift_shop', 'home_goods_store', 'book_store', 'jewelry_store', 'clothing_store', 'furniture_store', 'handicraft']),
  viewpoint: new Set(['observation_deck', 'scenic_spot', 'vista_point']),
  nature: new Set(['park', 'city_park', 'national_park', 'garden', 'botanical_garden', 'state_park', 'hiking_area']),
};
// A 'tourist_attraction' counts when its name says what it is.
const NAME_HINT: Partial<Record<Discover, RegExp>> = {
  market: /market|bazaar|walking street|ตลาด|ถนนคนเดิน|กาดหลวง|กาด/i,
  viewpoint: /view ?point|lookout|scenic|จุดชมวิว/i,
  museum: /museum|gallery|art|พิพิธภัณฑ์|หอศิลป์/i,
};
// Text queries in priority order per bucket (" in Chiang Mai" is appended).
const QUERIES: Array<{ b: Discover; q: string }> = [
  { b: 'nightlife', q: 'cocktail bar' }, { b: 'nightlife', q: 'craft beer bar' }, { b: 'nightlife', q: 'live music jazz bar' },
  { b: 'nightlife', q: 'rooftop bar' }, { b: 'nightlife', q: 'wine bar' }, { b: 'nightlife', q: 'pub' }, { b: 'nightlife', q: 'night club' },
  { b: 'market', q: 'night market' }, { b: 'market', q: 'local market' }, { b: 'market', q: 'fresh market' }, { b: 'market', q: 'walking street market' },
  { b: 'museum', q: 'museum' }, { b: 'museum', q: 'art gallery' }, { b: 'museum', q: 'contemporary art space' }, { b: 'museum', q: 'cultural centre' },
  { b: 'craft', q: 'handicraft workshop' }, { b: 'craft', q: 'ceramics studio' }, { b: 'craft', q: 'handmade crafts shop' },
  { b: 'craft', q: 'silver workshop' }, { b: 'craft', q: 'textile weaving shop' }, { b: 'craft', q: 'independent bookshop' },
  { b: 'viewpoint', q: 'viewpoint' }, { b: 'viewpoint', q: 'scenic lookout' },
  { b: 'nature', q: 'park' }, { b: 'nature', q: 'public garden' }, { b: 'nature', q: 'botanical garden' },
];
const queryKey = (x: { b: string; q: string }) => `${x.b}:${x.q}`;
// Row shape per bucket, as the OSM rows have it.
const META: Record<Discover, { type: 'public' | 'commercial'; explore: 'places' | 'food' | 'activities' }> = {
  nightlife: { type: 'commercial', explore: 'food' },
  market: { type: 'commercial', explore: 'places' },
  museum: { type: 'public', explore: 'places' },
  craft: { type: 'commercial', explore: 'activities' },
  viewpoint: { type: 'public', explore: 'places' },
  nature: { type: 'public', explore: 'places' },
};
/** A category label bucketOf() maps back to the same bucket. */
function labelFor(b: Discover, p: Place): string {
  const t = String(p?.primaryType || '');
  switch (b) {
    case 'nightlife': return t === 'night_club' ? 'Club' : /pub/.test(t) ? 'Pub' : 'Bar';
    case 'market': return 'Market';
    case 'museum': return t === 'art_gallery' ? 'Gallery' : /museum/.test(t) ? 'Museum' : 'Attraction';
    case 'craft': return t === 'book_store' ? 'Bookshop' : t === 'art_studio' ? 'Craft studio' : 'Craft shop';
    case 'viewpoint': return 'Viewpoint';
    case 'nature': return /garden/.test(t) ? 'Garden' : 'Park';
  }
}
function fitsBucket(b: Discover, p: Place): boolean {
  const pt = String(p?.primaryType || '');
  const types: string[] = Array.isArray(p?.types) ? p.types : [];
  const allowed = ALLOWED[b];
  if (pt && allowed.has(pt)) return true;
  // No (or a generic) primary type: one of its types has to fit.
  if (!pt || GENERIC_TYPES.has(pt)) {
    if (types.some((t) => allowed.has(t))) return true;
    const hint = NAME_HINT[b];
    if (pt === 'tourist_attraction' && hint && hint.test(String(p?.displayName?.text || ''))) return true;
  }
  return false;
}

const DISCOVER_FIELDS = `${FIELDS},nextPageToken`;
async function searchArea(q: string, cfg: City, pageToken?: string): Promise<{ places: Place[]; next: string | null }> {
  const res = await gmapsFetch('/places/v1/places:searchText', {
    method: 'POST',
    headers: { 'X-Goog-FieldMask': DISCOVER_FIELDS },
    body: JSON.stringify({
      textQuery: `${q} in ${cfg.label}`,
      locationBias: { circle: { center: { latitude: cfg.center.lat, longitude: cfg.center.lng }, radius: cfg.maxKm * 1000 } },
      pageSize: 20,
      languageCode: 'en',
      regionCode: 'TH',
      ...(pageToken ? { pageToken } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`places ${res.status}: ${JSON.stringify(data).slice(0, 160)}`);
  return { places: Array.isArray(data?.places) ? data.places : [], next: data?.nextPageToken || null };
}

const MAX_PAGES = 2;

// deno-lint-ignore no-explicit-any
async function discover(admin: Admin, cfg: City, body: any, t0: number) {
  const run = `${cfg.label}:discover`;
  const job = `curate-${cfg.slug}-topup`;
  const target = Math.max(1, Math.min(500, Number(body?.target) || 300));
  const batch = Math.max(1, Math.min(25, Number(body?.batch) || 10));
  const maxCalls = Math.max(1, Math.min(200, Number(body?.max_calls) || 120));

  const { data: lease, error: leaseErr } = await admin.rpc('curate_lease', { p_city: run, p_seconds: 150 });
  if (leaseErr) return { error: 'lease failed' };
  if (!lease) return { busy: true };
  if (lease.done) {
    await finishJob(admin, run, {}, true, job, {});
    return { done: true, mode: 'discover', added: 0 };
  }
  const callsBefore = Number(lease.stats?.google) || 0;
  const state = (lease.state && typeof lease.state === 'object') ? lease.state : {};
  const queriesDone = new Set<string>(Array.isArray(state.queries_done) ? state.queries_done : []);

  const delta: Record<string, number> = { google: 0, queries: 0, results: 0, activated: 0, known: 0, off_type: 0, far: 0, closed: 0, below_bar: 0, duplicate: 0, errors: 0, no_text: 0 };
  let done = false;
  let reason = '';
  let total = 0;
  const have: Record<string, number> = {};
  const quota: Record<string, number> = {};

  try {
    const all = await cityPois(admin, cfg);
    const known = all.filter((r) => typeof r.lat === 'number' && typeof r.lng === 'number');
    const placeIds = new Set(all.map((r) => r.place_id).filter(Boolean));
    for (const r of all) {
      if (!isActiveReal(r)) continue;
      total++;
      const b = bucketOf(r.category);
      if (b) have[b] = (have[b] || 0) + 1;
    }
    for (const b of Object.keys(QUOTA_300) as Bucket[]) quota[b] = Math.round((QUOTA_300[b] * target) / 300);

    const isKnown = (p: Place, at: { lat: number; lng: number }) => {
      if (placeIds.has(p.id)) return true;
      const name = String(p?.displayName?.text || '');
      return known.some((r) => metersBetween(at, { lat: r.lat, lng: r.lng }) <= 60 &&
        Math.max(...[r.name, r.name_th, r.source_data?.osm_name].filter(Boolean).map((n: string) => similarity(n, name))) >= 0.5);
    };
    const short = (b: Discover) => (have[b] || 0) < quota[b];

    let added = 0;
    while (!done) {
      if (total >= target) { done = true; reason = 'target'; break; }
      if (added >= batch || Date.now() - t0 > 80_000) break;
      if (callsBefore + delta.google >= maxCalls) { done = true; reason = 'call_cap'; break; }
      // The bucket furthest behind its quota that still has a query to try.
      const next = QUERIES
        .filter((x) => !queriesDone.has(queryKey(x)) && short(x.b))
        .sort((x, y) => ((have[x.b] || 0) / Math.max(1, quota[x.b])) - ((have[y.b] || 0) / Math.max(1, quota[y.b])))[0];
      if (!next) { done = true; reason = 'exhausted'; break; }

      delta.queries++;
      let token: string | undefined;
      let finished = true;
      for (let page = 0; page < MAX_PAGES; page++) {
        // Cut short (cap or time): the query runs again next time.
        if (callsBefore + delta.google >= maxCalls || Date.now() - t0 > 80_000) { finished = false; break; }
        let res: { places: Place[]; next: string | null };
        try {
          res = await searchArea(next.q, cfg, token);
        } catch (e) {
          delta.errors++;
          console.error(`[curate-city] discover "${next.q}" failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
          finished = false;
          break;
        } finally {
          delta.google++;
        }
        delta.results += res.places.length;
        // Best first: rating weighted by how many people gave it.
        const ranked = res.places
          .filter((p) => typeof p?.location?.latitude === 'number' && typeof p?.location?.longitude === 'number' && p?.id)
          .sort((a, b) => ((b.rating ?? 0) * Math.log10(10 + (b.userRatingCount ?? 0))) - ((a.rating ?? 0) * Math.log10(10 + (a.userRatingCount ?? 0))));
        for (const p of ranked) {
          if (total >= target || !short(next.b)) break;
          const at = { lat: p.location.latitude, lng: p.location.longitude };
          if (metersBetween(cfg.center, at) > cfg.maxKm * 1000) { delta.far++; continue; }
          if (isKnown(p, at)) { delta.known++; continue; }
          if (!fitsBucket(next.b, p)) { delta.off_type++; continue; }
          if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') { delta.closed++; continue; }
          if (!passesBar(p)) { delta.below_bar++; continue; }
          const ok = await insertDiscovered(admin, cfg, next, p, at, delta);
          placeIds.add(p.id);
          if (!ok) continue;
          known.push({ name: p.displayName?.text, lat: at.lat, lng: at.lng });
          total++;
          added++;
          have[next.b] = (have[next.b] || 0) + 1;
        }
        token = res.next || undefined;
        if (!token || total >= target || !short(next.b)) break;
      }
      if (finished) queriesDone.add(queryKey(next));
    }
  } catch (e) {
    console.error(`[curate-city] discover run failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    delta.errors++;
  } finally {
    await finishJob(admin, run, delta, done, done ? job : null, { queries_done: [...queriesDone], ...(reason ? { reason } : {}), target });
  }

  console.log(`[curate-city] discover ${cfg.label} +${delta.activated} total=${total}/${target} google=${delta.google} (all runs ${callsBefore + delta.google}/${maxCalls}) done=${done}${reason ? ` (${reason})` : ''} ${Date.now() - t0}ms`);
  return {
    mode: 'discover',
    done,
    reason: reason || null,
    added: delta.activated,
    total,
    remaining: Math.max(0, target - total),
    calls: { google: delta.google, google_all_runs: callsBefore + delta.google, cap: maxCalls },
    buckets: Object.fromEntries((Object.keys(ALLOWED) as Discover[]).map((b) => [b, `${have[b] || 0}/${quota[b] ?? '?'}`])),
    outcomes: delta,
  };
}

async function insertDiscovered(admin: Admin, cfg: City, q: { b: Discover; q: string }, p: Place, at: { lat: number; lng: number }, delta: Record<string, number>): Promise<boolean> {
  const photo = firstPhoto(p) as string;
  const hours = hoursFrom(p.regularOpeningHours);
  const price = p.priceLevel ? PRICE[p.priceLevel] : undefined;
  const priceRange = price?.range || null;
  const district = zoneOf(cfg.label, at.lat, at.lng);
  const types = (Array.isArray(p.types) ? p.types : []).filter((t: string) => !GENERIC_TYPES.has(t)).slice(0, 6);
  const now = new Date().toISOString();
  const curate = {
    status: 'activated', discovered: true, bucket: q.b, query: q.q, attempts: 1, text: 'ok', at: now,
    google: { id: p.id, rating: p.rating ?? null, reviews: p.userRatingCount ?? 0 },
  };
  const sourceData = {
    google: { primary_type: p.primaryType || null, types, price_level: p.priceLevel || null, photo, hours: p.regularOpeningHours?.weekdayDescriptions || null, fetched_at: now },
    curate,
  };
  const { data: row, error } = await admin.from('pois').insert({
    name: String(p.displayName?.text || '').slice(0, 120),
    type: META[q.b].type,
    category: labelFor(q.b, p),
    explore_category: META[q.b].explore,
    city: cfg.full,
    lat: at.lat,
    lng: at.lng,
    district,
    address: p.formattedAddress || null,
    place_id: p.id,
    rating: p.rating,
    reviews: p.userRatingCount ?? 0,
    opening_hours: hours,
    photo_url: proxyPhoto(photo),
    google_maps_url: p.googleMapsUri || null,
    price_range: priceRange,
    source: 'google_import',
    source_ref: `google:${p.id}`,
    source_data: sourceData,
    curation_status: 'ready',
    is_active: true,
    curated_at: now,
  }).select('id').single();
  if (error) {
    if ((error as { code?: string }).code === '23505') { delta.duplicate++; return false; }
    delta.errors++;
    console.error(`[curate-city] discover insert failed: ${error.message}`);
    return false;
  }
  delta.activated++;
  try {
    await saveInterim(admin, row.id, {
      th: factsText(q.b, district, hours, priceRange, 'th'),
      en: factsText(q.b, district, hours, priceRange, 'en'),
    });
  } catch (e) {
    delta.no_text++;
    console.warn(`[curate-city] facts failed for ${row.id}: ${String(e).slice(0, 160)}`);
    await admin.from('pois').update({ source_data: { ...sourceData, curate: { ...curate, text: 'failed' } } }).eq('id', row.id).then(() => null, () => null);
  }
  return true;
}

// =====================================================================
// mode 'refresh' — keep Google content no older than 30 days
// =====================================================================
const DETAIL_FIELDS = 'id,businessStatus,regularOpeningHours,rating,userRatingCount,photos,priceLevel';
const DAY_MS = 86_400_000;
const STALE_DAYS = 30;
const PAUSED_RECHECK_DAYS = 7;

// deno-lint-ignore no-explicit-any
async function refresh(admin: Admin, cfg: City, body: any, t0: number) {
  const run = `${cfg.label}:refresh`;
  const batch = Math.max(1, Math.min(60, Number(body?.batch) || 40));

  const { data: lease, error: leaseErr } = await admin.rpc('curate_lease', { p_city: run, p_seconds: 150 });
  if (leaseErr) return { error: 'lease failed' };
  if (!lease) return { busy: true };

  const delta: Record<string, number> = { google: 0, refreshed: 0, closed: 0, paused: 0, reopened: 0, not_found: 0, purged: 0, errors: 0, no_text: 0 };
  let stale: Row[] = [];
  let processed = 0;
  try {
    const now = Date.now();
    const fetchedAt = (r: Row) => Date.parse(String((sdOf(r).google as Record<string, unknown> | undefined)?.fetched_at || '')) || 0;
    const all = await cityPois(admin, cfg);
    stale = all.filter((r) => {
      if (!r.place_id || r.source === 'demo') return false;
      const age = now - fetchedAt(r);
      if (r.is_active) return age > STALE_DAYS * DAY_MS;
      // Temporarily closed by an earlier refresh: look again after a week.
      return (curateOf(r).status === 'closed_temporarily') && age > PAUSED_RECHECK_DAYS * DAY_MS;
    }).sort((a, b) => fetchedAt(a) - fetchedAt(b));

    // Places we no longer refresh (inactive candidates and closed places) may
    // still hold Google content from their last look (rating, reviews, hours):
    // after 30 days keep only the place_id. No Google call.
    const lastLook = (r: Row) => Math.max(fetchedAt(r), Date.parse(String(curateOf(r).at || '')) || 0);
    const holdsContent = (r: Row) => {
      const g = sdOf(r).google as Record<string, unknown> | undefined;
      const cg = curateOf(r).google as Record<string, unknown> | undefined;
      return (g && Object.keys(g).some((k) => !['fetched_at', 'not_found', 'business_status', 'purged_at'].includes(k))) ||
        (cg && Object.keys(cg).some((k) => k !== 'id')) || r.rating != null;
    };
    const purge = all.filter((r) => !r.is_active && r.source !== 'demo' && curateOf(r).status !== 'closed_temporarily' &&
      (r.source === 'osm' || r.source === 'google_import') && holdsContent(r) && now - lastLook(r) > STALE_DAYS * DAY_MS).slice(0, 200);
    for (const r of purge) {
      const sd = sdOf(r);
      const c = curateOf(r);
      const gid = (c.google as Record<string, unknown> | undefined)?.id;
      const patch: Record<string, unknown> = {
        rating: null,
        source_data: { ...sd, google: { purged_at: new Date().toISOString() }, curate: { ...c, google: gid ? { id: gid } : undefined } },
      };
      if (r.photo_url && isProxyPhoto(r.photo_url)) patch.photo_url = null;
      const { error } = await admin.from('pois').update(patch).eq('id', r.id);
      if (error) delta.errors++; else delta.purged++;
    }

    const queue = stale.slice(0, batch);
    await Promise.all(Array.from({ length: Math.min(5, queue.length) }, async () => {
      while (queue.length && Date.now() - t0 < 80_000) {
        const r = queue.shift()!;
        processed++;
        try {
          await refreshOne(admin, r, delta);
        } catch (e) {
          delta.errors++;
          console.error(`[curate-city] refresh ${r.id} failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
        }
      }
    }));
  } catch (e) {
    console.error(`[curate-city] refresh run failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    delta.errors++;
  } finally {
    await finishJob(admin, run, delta, false, null, { last_run_at: new Date().toISOString(), last_stale: stale.length });
  }

  console.log(`[curate-city] refresh ${cfg.label} stale=${stale.length} processed=${processed} refreshed=${delta.refreshed} closed=${delta.closed} paused=${delta.paused} google=${delta.google} ${Date.now() - t0}ms`);
  return { mode: 'refresh', stale: stale.length, processed, remaining: Math.max(0, stale.length - processed), calls: { google: delta.google }, outcomes: delta };
}

async function refreshOne(admin: Admin, r: Row, delta: Record<string, number>) {
  const res = await gmapsFetch(`/places/v1/places/${encodeURIComponent(r.place_id)}`, {
    method: 'GET',
    headers: { 'X-Goog-FieldMask': DETAIL_FIELDS },
  });
  delta.google++;
  const p = await res.json().catch(() => ({}));
  const sd = sdOf(r);
  const prevGoogle = (sd.google && typeof sd.google === 'object') ? sd.google as Record<string, unknown> : {};
  const prevCurate = curateOf(r);
  const now = new Date().toISOString();

  if (res.status === 404) {
    // The id no longer resolves. Keep the place (a curator decides), stop
    // re-asking for a month, and drop the Google content we were holding.
    delta.not_found++;
    const { error } = await admin.from('pois').update({
      rating: null,
      source_data: { ...sd, google: { fetched_at: now, not_found: true }, curate: { ...prevCurate, google: { id: r.place_id }, refresh: 'not_found', at: now } },
    }).eq('id', r.id);
    if (error) throw new Error(`update: ${error.message}`);
    return;
  }
  if (!res.ok) throw new Error(`details ${res.status}: ${JSON.stringify(p).slice(0, 160)}`);

  const google = {
    ...prevGoogle,
    price_level: p.priceLevel || null,
    photo: firstPhoto(p) ?? prevGoogle.photo ?? null,
    hours: p.regularOpeningHours?.weekdayDescriptions || null,
    business_status: p.businessStatus || null,
    fetched_at: now,
  };

  if (p.businessStatus === 'CLOSED_PERMANENTLY') {
    delta.closed++;
    const { error } = await admin.from('pois').update({
      is_active: false,
      curation_status: 'passed',
      source_data: { ...sd, google: { business_status: p.businessStatus, fetched_at: now }, curate: { ...prevCurate, google: { id: r.place_id }, status: 'closed', before: prevCurate.status ?? null, refresh: 'closed', at: now } },
    }).eq('id', r.id);
    if (error) throw new Error(`update: ${error.message}`);
    return;
  }
  if (p.businessStatus === 'CLOSED_TEMPORARILY') {
    if (r.is_active) delta.paused++;
    const { error } = await admin.from('pois').update({
      is_active: false,
      source_data: {
        ...sd, google,
        curate: { ...prevCurate, status: 'closed_temporarily', before: prevCurate.status === 'closed_temporarily' ? prevCurate.before : (prevCurate.status ?? null), refresh: 'closed_temporarily', at: now },
      },
    }).eq('id', r.id);
    if (error) throw new Error(`update: ${error.message}`);
    return;
  }

  // Operational (or no status given): refresh the Google-derived columns.
  const hours = hoursFrom(p.regularOpeningHours);
  const price = p.priceLevel ? PRICE[p.priceLevel] : undefined;
  // price_range is ours to replace only when it came from Google before (or is empty).
  const prevGooglePrice = prevGoogle.price_level ? PRICE[String(prevGoogle.price_level)]?.range ?? null : null;
  const priceIsGoogle = !r.price_range || (prevGooglePrice !== null && r.price_range === prevGooglePrice);
  const priceRange = priceIsGoogle ? (price?.range || null) : r.price_range;
  const photo = firstPhoto(p);
  const reopened = !r.is_active && prevCurate.status === 'closed_temporarily';
  const curateGoogle = { ...((prevCurate.google && typeof prevCurate.google === 'object') ? prevCurate.google as object : {}), id: r.place_id, rating: p.rating ?? null, reviews: p.userRatingCount ?? 0 };
  const patch: Record<string, unknown> = {
    rating: p.rating ?? null,
    reviews: p.userRatingCount ?? 0,
    opening_hours: hours ?? r.opening_hours ?? null,
    price_range: priceRange,
    source_data: {
      ...sd, google,
      curate: reopened
        ? { ...prevCurate, google: curateGoogle, status: prevCurate.before || 'activated', refresh: 'reopened', at: now }
        : { ...prevCurate, google: curateGoogle, refresh: 'ok', refreshed_at: now },
    },
  };
  if (photo && isProxyPhoto(r.photo_url)) patch.photo_url = proxyPhoto(photo);
  if (reopened) { patch.is_active = true; delta.reopened++; }
  const { error } = await admin.from('pois').update(patch).eq('id', r.id);
  if (error) throw new Error(`update: ${error.message}`);
  delta.refreshed++;

  const b = bucketOf(r.category);
  if (!b) return;
  try {
    await saveInterim(admin, r.id, {
      th: factsText(b, r.district || null, hours ?? r.opening_hours ?? null, priceRange, 'th'),
      en: factsText(b, r.district || null, hours ?? r.opening_hours ?? null, priceRange, 'en'),
    });
  } catch (e) {
    delta.no_text++;
    console.warn(`[curate-city] refresh facts failed for ${r.id}: ${String(e).slice(0, 160)}`);
  }
}

// =====================================================================
// mode 'samples' — a labelled SAMPLE local story per place (see header)
// =====================================================================
// Haiku 5.5: ~1/20 of Sonnet 5.5; the validator still guards every sample.
const SAMPLE_MODEL = 'claude-haiku-5-5';
const STORY_COLS = ['story', 'host_name', 'insider_tip', 'order_this', 'best_moment'] as const;
/** What heard_stats() / hasLocalKnowledge() count as a local having spoken. */
const hasRealStory = (r: Row) => STORY_COLS.some((c) => typeof r[c] === 'string' && r[c].trim().length > 0);

// deno-lint-ignore no-explicit-any
async function samples(admin: Admin, cfg: City, body: any, t0: number) {
  const run = `${cfg.label}:samples`;
  const job = `curate-${cfg.slug}-samples`;
  const batch = Math.max(1, Math.min(25, Number(body?.batch) || 15));
  const maxCalls = Math.max(1, Math.min(400, Number(body?.max_calls) || 320));

  const { data: lease, error: leaseErr } = await admin.rpc('curate_lease', { p_city: run, p_seconds: 150 });
  if (leaseErr) return { error: 'lease failed' };
  if (!lease) return { busy: true };
  if (lease.done) {
    await finishJob(admin, run, {}, true, job, {});
    return { done: true, mode: 'samples', written: 0 };
  }
  const callsBefore = Number(lease.stats?.claude) || 0;
  const delta: Record<string, number> = { claude: 0, written: 0, retried: 0, rejected: 0, raced: 0, errors: 0 };
  let done = false;
  let reason = '';
  let todo: Row[] = [];
  let processed = 0;

  try {
    const { data, error } = await admin.from('pois')
      .select('id,name,name_th,category,district,opening_hours,price_range,source,source_data,is_active,story,host_name,insider_tip,order_this,best_moment')
      .eq('is_active', true).ilike('city', `${cfg.prefix}%`).range(0, 9999);
    if (error) throw new Error(`pois read: ${error.message}`);
    todo = ((data || []) as Row[]).filter((r) => {
      if (!isActiveReal(r) || hasRealStory(r)) return false;
      const sd = sdOf(r);
      return !sd.sample_story && !sd.sample_skip;
    });
    // Finished only when a run starts with nothing left: a sample lost to a
    // concurrent source_data write is simply written again next minute.
    if (!todo.length) { done = true; reason = 'complete'; }
    else if (callsBefore >= maxCalls) { done = true; reason = 'call_cap'; }

    const queue = done ? [] : todo.slice(0, batch);
    const capLeft = () => callsBefore + delta.claude < maxCalls;
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
      while (queue.length && capLeft() && Date.now() - t0 < 90_000) {
        const r = queue.shift()!;
        processed++;
        try {
          await sampleOne(admin, cfg, r, delta, capLeft);
        } catch (e) {
          delta.errors++;
          console.error(`[curate-city] sample ${r.id} failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
        }
      }
    }));
  } catch (e) {
    console.error(`[curate-city] samples run failed: ${String((e as Error)?.message ?? e).slice(0, 200)}`);
    delta.errors++;
  } finally {
    await finishJob(admin, run, delta, done, done ? job : null, { ...(reason ? { reason } : {}), remaining: Math.max(0, todo.length - delta.written - delta.rejected), max_calls: maxCalls });
  }

  console.log(`[curate-city] samples ${cfg.label} todo=${todo.length} processed=${processed} written=${delta.written} rejected=${delta.rejected} claude=${delta.claude} (all runs ${callsBefore + delta.claude}/${maxCalls}) done=${done}${reason ? ` (${reason})` : ''} ${Date.now() - t0}ms`);
  return {
    mode: 'samples',
    done,
    reason: reason || null,
    written: delta.written,
    remaining: Math.max(0, todo.length - delta.written - delta.rejected),
    calls: { claude: delta.claude, claude_all_runs: callsBefore + delta.claude, cap: maxCalls },
    outcomes: delta,
  };
}

async function sampleOne(admin: Admin, cfg: City, r: Row, delta: Record<string, number>, capLeft: () => boolean) {
  const sd = sdOf(r);
  const google = (sd.google && typeof sd.google === 'object') ? sd.google as Record<string, unknown> : {};
  const curate = curateOf(r);
  const b = bucketOf(r.category) ?? (typeof curate.bucket === 'string' && curate.bucket in KIND ? curate.bucket as Bucket : null);
  const kind = b ? KIND[b] : { en: String(r.category || 'Place'), th: String(r.category || 'สถานที่') };
  const facts = {
    name: String(r.name || ''),
    name_th: r.name_th || null,
    kind_en: kind.en,
    kind_th: kind.th,
    category: r.category || null,
    area: r.district || null,
    hours: r.opening_hours || null,
    price: typeof r.price_range === 'string' && /^฿{1,4}$/.test(r.price_range) ? r.price_range : null,
    types: Array.isArray(google.types) ? (google.types as string[]).slice(0, 6) : [],
  };
  // Words the sample may use although they look like names (the place, its area, the city).
  const allow = [r.name, r.name_th, r.district, cfg.label].filter((x): x is string => typeof x === 'string' && !!x.trim());

  let problems: string[] = [];
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (!capLeft()) return;
    if (attempt === 2) delta.retried++;
    delta.claude++;
    const raw = await aiJson({ system: SAMPLE_SYSTEM, user: sampleUserPrompt(facts, problems), model: SAMPLE_MODEL, effort: 'low', noThinking: true, maxTokens: 1500 });
    const v = validateSample(raw, allow);
    if (v.ok) {
      const { data: wrote, error } = await admin.rpc('curate_set_sample', { p_poi: r.id, p_key: 'sample_story', p_value: toStored(v.value, SAMPLE_MODEL) });
      if (error) throw new Error(`set sample: ${error.message}`);
      if (wrote) delta.written++; else delta.raced++; // a curator wrote a story (or a sample landed) meanwhile
      return;
    }
    problems = v.problems;
  }
  // Two answers broke the rules: skip the place for good (no third call).
  delta.rejected++;
  console.warn(`[curate-city] sample rejected for ${r.id}: ${problems.slice(0, 4).join('; ')}`);
  const { error } = await admin.rpc('curate_set_sample', { p_poi: r.id, p_key: 'sample_skip', p_value: { at: new Date().toISOString(), problems: problems.slice(0, 6) } });
  if (error) throw new Error(`set skip: ${error.message}`);
}
