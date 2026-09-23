# Seeding a city's candidates from OpenStreetMap

The First 300 of a city start as **candidates**: real places from
OpenStreetMap, stored inactive (`is_active = false`, `curation_status =
'candidate'`, `source = 'osm'`) so no traveller sees them until a curator has
stood there and filled in the Experience Object in Admin → Field kit.

Why OpenStreetMap and not Google: Google's Places terms allow storing only the
`place_id`. OSM data is ODbL — storable, with attribution
("© OpenStreetMap contributors"), which the app and routte.to carry.

```bash
# 1. Download (bbox = south,west,north,east). Overpass is often busy; retry.
curl -s -X POST https://overpass-api.de/api/interpreter \
  -H "User-Agent: Routte-curation/1.0 (partners@routte.to)" \
  --data-urlencode 'data=[out:json][timeout:160];(nwr["amenity"~"^(cafe|restaurant|bar|pub|ice_cream|marketplace)$"]["name"](S,W,N,E);nwr["tourism"~"^(museum|gallery|viewpoint|attraction|artwork)$"]["name"](S,W,N,E);nwr["amenity"="place_of_worship"]["religion"="buddhist"]["name"](S,W,N,E);nwr["shop"~"^(craft|art|books|tea|coffee|pottery)$"]["name"](S,W,N,E);nwr["leisure"~"^(park|garden)$"]["name"](S,W,N,E););out center tags;' \
  -o osm.json

# 2. Edit ZONES / QUOTA / city in osm-seed.mjs for the new city, then:
node scripts/city-seed/osm-seed.mjs osm.json seed.sql

# 3. Apply (never `db push` on this project — see README.md)
npx supabase db query --linked -f seed.sql
```

Chiang Mai (2026-09-23): 2,690 OSM places in the city bbox → 476 candidates,
~55–68 per zone across Nimman, Old City, Santitham, Riverside, Night Bazaar,
Wua Lai and Suthep. Re-running is safe: rows are keyed on (source, source_ref).
