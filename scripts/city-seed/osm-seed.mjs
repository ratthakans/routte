import fs from 'fs';
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const ZONES = [ // first match wins
  ['Nimman', 18.792, 18.806, 98.960, 98.976],
  ['Old City', 18.781, 18.796, 98.978, 98.998],
  ['Night Bazaar', 18.768, 18.785, 98.995, 99.005],
  ['Santitham', 18.796, 18.820, 98.976, 98.998],
  ['Riverside', 18.775, 18.810, 99.000, 99.020],
  ['Wua Lai', 18.762, 18.781, 98.975, 98.998],
  ['Suthep', 18.775, 18.812, 98.930, 98.960],
];
const zoneOf = (lat, lng) => (ZONES.find(([, a, b, c, dd]) => lat >= a && lat < b && lng >= c && lng < dd) || ['Other'])[0];
const kindOf = (t) => t.amenity || t.tourism || t.shop || t.leisure;
const GROUP = (k) => ({ place_of_worship: 'culture', museum: 'culture', gallery: 'culture', attraction: 'culture', artwork: 'culture', arts_centre: 'culture', viewpoint: 'nature', park: 'nature', garden: 'nature', cafe: 'cafe', coffee: 'cafe', tea: 'cafe', ice_cream: 'cafe', restaurant: 'food', marketplace: 'market', bar: 'night', pub: 'night', nightclub: 'night', craft: 'craft', art: 'craft', books: 'craft', pottery: 'craft' }[k] || 'other');
const QUOTA = { culture: 14, cafe: 18, food: 20, night: 6, market: 4, nature: 4, craft: 4 };   // per zone ≈ 70
const LABEL = { place_of_worship: 'Temple', museum: 'Museum', gallery: 'Gallery', attraction: 'Attraction', artwork: 'Public art', arts_centre: 'Arts centre', viewpoint: 'Viewpoint', park: 'Park', garden: 'Garden', cafe: 'Cafe', coffee: 'Coffee roaster', tea: 'Tea house', ice_cream: 'Ice cream', restaurant: 'Restaurant', marketplace: 'Market', bar: 'Bar', pub: 'Pub', nightclub: 'Club', craft: 'Craft studio', art: 'Art shop', books: 'Bookshop', pottery: 'Pottery' };
const thai = (s) => /[฀-๿]/.test(s || '');
// A place with more of itself written down is a better lead for a curator.
const richness = (t) => ['opening_hours', 'website', 'phone', 'cuisine', 'name:en', 'name:th', 'addr:street', 'wikidata', 'description'].filter((k) => t[k]).length + (t.wikidata ? 3 : 0);

const pool = {};
for (const e of d.elements) {
  const t = e.tags || {}; const k = kindOf(t); if (!k || !t.name) continue;
  const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon; if (typeof lat !== 'number') continue;
  const z = zoneOf(lat, lng); const g = GROUP(k); if (g === 'other') continue;
  (pool[z] ||= {}); (pool[z][g] ||= []).push({ e, t, k, lat, lng, z, g, r: richness(t) });
}
const picked = [];
for (const [z, groups] of Object.entries(pool)) {
  const scale = z === 'Other' ? 0.5 : 1;
  for (const [g, list] of Object.entries(groups)) {
    list.sort((a, b) => b.r - a.r);
    picked.push(...list.slice(0, Math.round((QUOTA[g] || 0) * scale)));
  }
}
const rows = picked.map(({ e, t, k, lat, lng, z, g }) => {
  const en = t['name:en'] || (!thai(t.name) ? t.name : null);
  const th = t['name:th'] || (thai(t.name) ? t.name : null);
  const commercial = ['cafe', 'food', 'night', 'market', 'craft'].includes(g);
  const cuisine = t.cuisine ? ` · ${t.cuisine.split(';')[0].replace(/_/g, ' ')}` : '';
  return {
    name: (en || th).slice(0, 120),
    name_th: th ? th.slice(0, 120) : null,
    type: commercial ? 'commercial' : 'public',
    category: (LABEL[k] || k) + (k === 'restaurant' ? cuisine : ''),
    explore_category: ['cafe', 'food', 'night'].includes(g) ? 'food' : g === 'craft' ? 'activities' : 'places',
    city: 'Chiang Mai, Thailand',
    district: z === 'Other' ? null : z,
    lat: +lat.toFixed(6), lng: +lng.toFixed(6),
    website: t.website || t['contact:website'] || null,
    phone: t.phone || t['contact:phone'] || null,
    source_ref: `${e.type}/${e.id}`,
    source_data: Object.fromEntries(Object.entries({ opening_hours: t.opening_hours, cuisine: t.cuisine, wikidata: t.wikidata, street: t['addr:street'], description: t.description, osm_name: t.name }).filter(([, v]) => v)),
  };
});
const byZone = rows.reduce((a, r) => ((a[r.district || 'Other'] = (a[r.district || 'Other'] || 0) + 1), a), {});
const byType = rows.reduce((a, r) => ((a[r.category.split(' ·')[0]] = (a[r.category.split(' ·')[0]] || 0) + 1), a), {});
console.error('rows', rows.length, byZone, byType);
const json = JSON.stringify(rows);
if (json.includes('$osm$')) throw new Error('delimiter clash');
fs.writeFileSync(process.argv[3], `begin;
insert into public.pois (name, name_th, type, category, explore_category, city, district, lat, lng, website, phone,
                         is_active, curation_status, source, source_ref, source_data)
select r.name, r.name_th, r.type::public.poi_type, r.category, r.explore_category, r.city, r.district, r.lat, r.lng, r.website, r.phone,
       false, 'candidate', 'osm', r.source_ref, r.source_data
  from jsonb_to_recordset($osm$${json}$osm$::jsonb) as r(
    name text, name_th text, type text, category text, explore_category text, city text, district text,
    lat double precision, lng double precision, website text, phone text, source_ref text, source_data jsonb)
on conflict (source, source_ref) where source_ref is not null do nothing;
commit;
`);
