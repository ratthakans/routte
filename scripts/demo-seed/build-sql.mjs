// Builds the SQL for the demo catalogue: 300 fictional Chiang Mai venues.
//
//   node scripts/demo-seed/build-sql.mjs photos.json > demo-seed.sql
//
// photos.json maps venue name → { url, credit } (or a bare URL). Venues without
// one fall back to the app's category imagery. Photos are CC0 / public domain
// from Openverse; each credit is kept in source_data.photo (and in
// photo-credits.json next to this script). Everything lands as source='demo'
// in the city 'Demo Chiang Mai', which member-facing reads never match and the
// read policy hides from anyone without an admin or demo role — see
// supabase/migrations/20260926091000_demo_catalogue.sql. Re-running replaces
// the catalogue: it deletes every source='demo' row first.
//
// Every name, host and story here is invented. Names were checked against the
// 2,690 real OpenStreetMap places in the city and the live POI table.
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const photos = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : {};

const ZONES = { // same boxes as scripts/city-seed/osm-seed.mjs
  'Nimman': [18.792, 18.806, 98.960, 98.976],
  'Old City': [18.781, 18.796, 98.978, 98.998],
  'Night Bazaar': [18.768, 18.785, 98.995, 99.005],
  'Santitham': [18.796, 18.820, 98.976, 98.998],
  'Riverside': [18.775, 18.810, 99.000, 99.020],
  'Wua Lai': [18.762, 18.781, 98.975, 98.998],
  'Suthep': [18.775, 18.812, 98.930, 98.960],
};

// [category text, explore_category, poi type]
const KIND = {
  cafe: ['cafe', 'food', 'commercial'],
  tea: ['tea house', 'food', 'commercial'],
  bakery: ['bakery', 'food', 'commercial'],
  noodle: ['noodle shop', 'food', 'commercial'],
  restaurant: ['restaurant', 'food', 'commercial'],
  street: ['street food', 'food', 'commercial'],
  gallery: ['art gallery', 'places', 'public'],
  museum: ['museum', 'places', 'public'],
  craft: ['craft studio', 'activities', 'commercial'],
  bar: ['bar', 'food', 'commercial'],
  music: ['live music venue', 'activities', 'commercial'],
  market: ['market', 'places', 'public'],
  garden: ['garden', 'places', 'public'],
  viewpoint: ['viewpoint', 'places', 'public'],
  spa: ['spa', 'activities', 'commercial'],
};

const SUGGESTED = { 'first-date': 'couple', group: 'friends', 'with-kids': 'family', solo: 'solo' };

// Deterministic placement: the same name always lands on the same spot.
const hash = (s) => { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rand = (seed) => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const q = (v) => (v === null || v === undefined || v === '' ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const arr = (xs) => `array[${xs.map(q).join(',')}]::text[]`;

const rows = fs.readdirSync(path.join(here, 'data')).filter((f) => f.endsWith('.json')).sort()
  .flatMap((f) => JSON.parse(fs.readFileSync(path.join(here, 'data', f), 'utf8')));

const values = rows.map((r) => {
  const [name, nameTh, cat, zone, story, host, role, since, times, moment, goodFor, order, tip, avoid, moods, noise, price, hours] = r;
  const [category, explore, type] = KIND[cat];
  const [a, b, c, d] = ZONES[zone];
  const rnd = rand(hash(name));
  const pad = 0.12; // keep off the box edges
  const lat = +(a + (b - a) * (pad + (1 - 2 * pad) * rnd())).toFixed(6);
  const lng = +(c + (d - c) * (pad + (1 - 2 * pad) * rnd())).toFixed(6);
  const gf = goodFor.split('|');
  const suggested = [...new Set(gf.map((g) => SUGGESTED[g]).filter(Boolean))];
  return `(${[
    q(name), q(nameTh), `'${type}'::public.poi_type`, q(category), q(explore), q('Demo Chiang Mai'), q(zone), lat, lng,
    'true', q('demo'), q(`demo:${hash(name).toString(36)}`), q('ready'),
    q(story), q('merchant'), q(host), q(role), since,
    arr(times.split('|')), q(moment), arr(gf), arr(suggested), q(order), q(tip), q(avoid),
    arr(moods.split('|')), q(noise), price || 'null', q(hours),
    q(typeof photos[name] === 'string' ? photos[name] : photos[name]?.url ?? null),
    photos[name]?.credit ? `${q(JSON.stringify({ demo: true, photo: photos[name].credit }))}::jsonb` : `'{"demo": true}'::jsonb`,
  ].join(', ')})`;
});

console.log(`-- Demo catalogue: ${rows.length} fictional venues (source='demo', city 'Demo Chiang Mai').
begin;
delete from public.pois where source = 'demo';
insert into public.pois (
  name, name_th, type, category, explore_category, city, district, lat, lng,
  is_active, source, source_ref, curation_status,
  story, story_source, host_name, host_role, since_year,
  best_time, best_moment, good_for, suggested_for, order_this, insider_tip, avoid_when,
  moods, noise, price_per_person, opening_hours, photo_url, source_data
) values
${values.join(',\n')};
commit;`);
