// Server-side POI CSV import.
// Client uploads CSV to `poi-imports` bucket, then invokes this function with
// { importId, storagePath }. The function verifies admin role, parses the CSV,
// enriches missing coords via Google Places, upserts into `pois` (idempotent by
// place_id), and updates the `poi_imports` row with live progress.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { parse } from 'jsr:@std/csv/parse';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { gmapsFetch } from '../_shared/google-maps.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;

type RawRow = Record<string, string>;
type Tier = 'standard' | 'pro' | 'premium';

const PUBLIC_HINTS = ['temple', 'palace', 'shrine', 'park', 'museum', 'landmark', 'historical', 'gallery', 'monument'];
const COMMERCIAL_HINTS = ['shopping', 'mall', 'restaurant', 'cafe', 'coffee', 'bar', 'nightlife', 'food', 'market'];

const inferType = (raw: string): 'public' | 'commercial' => {
  const t = (raw || '').toLowerCase();
  if (t === 'public' || t === 'commercial') return t;
  if (COMMERCIAL_HINTS.some((h) => t.includes(h))) return 'commercial';
  if (PUBLIC_HINTS.some((h) => t.includes(h))) return 'public';
  return 'public';
};

const normTier = (raw: string): Tier | null => {
  const t = (raw || '').trim().toLowerCase();
  if (!t) return null;
  if (t === 'standard' || t === 'pro' || t === 'premium') return t;
  if (t === 'vip') return 'premium';
  if (t === 'basic') return 'standard';
  return null;
};

const computeExpiry = (tier: Tier): string => {
  const d = new Date();
  const days = tier === 'premium' ? 365 : tier === 'pro' ? 180 : 90;
  d.setDate(d.getDate() + days);
  return d.toISOString();
};

const arr = (v: string) => (v ? v.split('|').map((s) => s.trim()).filter(Boolean) : []);

interface NormRow {
  rowNum: number;
  payload: Record<string, unknown>;
  tier: Tier | null;
  needsGeocode: boolean;
  errors: string[];
}

const normalize = (r: RawRow, i: number): NormRow => {
  const n: Record<string, string> = {};
  for (const [k, v] of Object.entries(r)) {
    n[k.replace(/^\uFEFF/, '').trim().toLowerCase()] = (v ?? '').toString();
  }
  const errors: string[] = [];
  const name = n.name?.trim();
  const city = n.city?.trim();
  if (!name) errors.push('name required');
  if (!city) errors.push('city required');

  const latNum = parseFloat(n.lat);
  const lngNum = parseFloat(n.lng);
  const hasCoords = !isNaN(latNum) && !isNaN(lngNum);

  const rawType = n.type?.trim() || '';
  const tier = normTier(n.subscription_tier || n.tier || '');

  return {
    rowNum: i + 2,
    errors,
    tier,
    needsGeocode: !hasCoords && !!name && !!city,
    payload: {
      name, city,
      type: inferType(rawType),
      category: n.category?.trim() || (rawType || 'attraction'),
      lat: hasCoords ? latNum : null,
      lng: hasCoords ? lngNum : null,
      explore_category: n.explore_category?.trim() || 'places',
      district: n.district?.trim() || null,
      province: n.province?.trim() || null,
      address: n.address?.trim() || null,
      phone: n.phone?.trim() || null,
      website: n.website?.trim() || null,
      google_maps_url: n.google_maps_url?.trim() || null,
      price_range: n.price_range?.trim() || null,
      description: n.description?.trim() || null,
      mood: n.mood?.trim() || null,
      opening_hours: n.opening_hours?.trim() || null,
      dwell_minutes: parseInt(n.dwell_minutes) || 50,
      crowd_level: n.crowd_level?.trim() || null,
      photo_url: n.photo_url?.trim() || null,
      tags: arr(n.tags),
      highlights: arr(n.highlights),
      best_time: arr(n.best_time),
      suggested_for: arr(n.suggested_for),
      is_active: true,
    },
  };
};

async function searchPlace(query: string): Promise<{ lat: number; lng: number; place_id: string } | null> {
  if (!Deno.env.get('GOOGLE_MAPS_API_KEY')) return null;
  try {
    const r = await gmapsFetch('/places/v1/places:searchText', {
      method: 'POST',
      headers: { 'X-Goog-FieldMask': 'places.id,places.location' },
      body: JSON.stringify({ textQuery: query, maxResultCount: 1 }),
    });
    const j = await r.json();
    const first = j?.places?.[0];
    if (!first?.location) return null;
    return {
      lat: first.location.latitude,
      lng: first.location.longitude,
      place_id: first.id,
    };
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    // Verify the caller is an admin
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const userClient = createClient(SUPABASE_URL, ANON, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const { data: isAdmin } = await userClient.rpc('has_role', { _user_id: user.id, _role: 'admin' });
    if (!isAdmin) {
      return new Response(JSON.stringify({ error: 'Admin only' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json().catch(() => ({}));
    const { importId, storagePath } = body || {};
    if (!importId || !storagePath) {
      return new Response(JSON.stringify({ error: 'importId and storagePath required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);

    // Mark running
    await admin.from('poi_imports').update({ status: 'running' }).eq('id', importId);

    // Download CSV
    const dl = await admin.storage.from('poi-imports').download(storagePath);
    if (dl.error || !dl.data) {
      await admin.from('poi_imports').update({
        status: 'failed',
        finished_at: new Date().toISOString(),
        errors: [{ msg: `download failed: ${dl.error?.message || 'unknown'}` }],
      }).eq('id', importId);
      return new Response(JSON.stringify({ error: 'download failed' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const text = await dl.data.text();
    const records = parse(text, { skipFirstRow: true, strip: true }) as RawRow[];

    const rows = records.map(normalize);
    const validRows = rows.filter((r) => r.errors.length === 0);
    const errs: { row: number; msg: string }[] = rows
      .filter((r) => r.errors.length > 0)
      .map((r) => ({ row: r.rowNum, msg: r.errors.join(', ') }));

    await admin.from('poi_imports').update({
      total: rows.length,
      skipped: errs.length,
    }).eq('id', importId);

    // Geocode missing coords (cap at 100/import to stay inside CPU budget)
    const toGeo = validRows.filter((r) => r.needsGeocode).slice(0, 100);
    for (const r of toGeo) {
      const hit = await searchPlace(`${r.payload.name}, ${r.payload.city}`);
      if (hit) {
        r.payload.lat = hit.lat;
        r.payload.lng = hit.lng;
        (r.payload as any).place_id = hit.place_id;
        r.needsGeocode = false;
      }
    }

    // Drop rows still missing coords
    const insertable = validRows.filter((r) => r.payload.lat != null && r.payload.lng != null);
    const dropped = validRows.length - insertable.length;
    if (dropped > 0) {
      for (const r of validRows.filter((x) => x.payload.lat == null)) {
        errs.push({ row: r.rowNum, msg: 'no coordinates (geocode failed)' });
      }
    }

    // Upsert in batches of 100
    const CHUNK = 100;
    let inserted = 0;
    let updated = 0;

    // Partition: rows with place_id can upsert; rows without need plain insert with dup-check
    const withPlace = insertable.filter((r) => (r.payload as any).place_id);
    const noPlace = insertable.filter((r) => !(r.payload as any).place_id);

    for (let i = 0; i < withPlace.length; i += CHUNK) {
      const slice = withPlace.slice(i, i + CHUNK);
      const batch = slice.map((r) => ({ ...r.payload, created_by: user.id }));
      // Know which place_ids already exist so we can split inserted vs updated.
      const placeIds = slice.map((r) => (r.payload as any).place_id);
      const { data: existing } = await admin
        .from('pois').select('place_id').in('place_id', placeIds);
      const existSet = new Set((existing || []).map((e: any) => e.place_id));

      const { data, error } = await admin
        .from('pois')
        .upsert(batch as any, { onConflict: 'place_id', ignoreDuplicates: false })
        .select('id, place_id');
      if (error) {
        errs.push({ row: 0, msg: `upsert batch failed: ${error.message}` });
      } else {
        const rowsRet = (data || []) as Array<{ id: string; place_id: string }>;
        inserted += rowsRet.filter((row) => !existSet.has(row.place_id)).length;
        updated += rowsRet.filter((row) => existSet.has(row.place_id)).length;
        // Subscriptions apply here too — geocoded rows land in this branch.
        const byPlace = new Map(rowsRet.map((row) => [row.place_id, row.id]));
        const subs = slice
          .filter((r) => r.tier && byPlace.has((r.payload as any).place_id))
          .map((r) => ({
            poi_id: byPlace.get((r.payload as any).place_id),
            tier: r.tier,
            expires_at: computeExpiry(r.tier),
            created_by: user.id,
          }));
        if (subs.length > 0) {
          await admin.from('poi_subscriptions').insert(subs as any);
        }
      }
      await admin.from('poi_imports').update({
        processed: i + batch.length,
        inserted,
        updated,
      }).eq('id', importId);
    }

    // Plain insert for rows without place_id — duplicate-check by name+city
    if (noPlace.length > 0) {
      const names = [...new Set(noPlace.map((r) => r.payload.name as string))];
      const { data: existing } = await admin
        .from('pois')
        .select('name, city')
        .in('name', names);
      const seen = new Set((existing || []).map((e: any) =>
        `${e.name.toLowerCase()}__${e.city.toLowerCase()}`));
      const fresh = noPlace.filter((r) => !seen.has(
        `${(r.payload.name as string).toLowerCase()}__${(r.payload.city as string).toLowerCase()}`));
      const skipDup = noPlace.length - fresh.length;
      for (const r of noPlace.filter((x) => seen.has(
        `${(x.payload.name as string).toLowerCase()}__${(x.payload.city as string).toLowerCase()}`))) {
        errs.push({ row: r.rowNum, msg: 'duplicate (name+city exists)' });
      }

      for (let i = 0; i < fresh.length; i += CHUNK) {
        const batch = fresh.slice(i, i + CHUNK).map((r) => ({ ...r.payload, created_by: user.id }));
        const { data, error } = await admin
          .from('pois')
          .insert(batch as any)
          .select('id');
        if (error) {
          errs.push({ row: 0, msg: `insert batch failed: ${error.message}` });
        } else {
          inserted += data?.length || 0;
          // Attach subscriptions for any rows that had a tier
          const subs = (data || []).map((row: any, idx: number) => {
            const r = fresh[i + idx];
            if (!r?.tier) return null;
            return {
              poi_id: row.id,
              tier: r.tier,
              expires_at: computeExpiry(r.tier),
              created_by: user.id,
            };
          }).filter(Boolean);
          if (subs.length > 0) {
            await admin.from('poi_subscriptions').insert(subs as any);
          }
        }
      }
    }

    const finalSkipped = errs.length;
    await admin.from('poi_imports').update({
      status: 'completed',
      finished_at: new Date().toISOString(),
      processed: rows.length,
      inserted,
      updated,
      skipped: finalSkipped,
      errors: errs.slice(0, 500),
    }).eq('id', importId);

    return new Response(JSON.stringify({
      ok: true,
      total: rows.length,
      inserted,
      updated,
      skipped: finalSkipped,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'unknown error';
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
