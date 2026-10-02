import { supabase } from '@/integrations/supabase/client';
import type { GeneratedRoute, RouteStop } from '@/data/mockData';
import type { SavedRoute } from '@/stores/useRouteStore';
import { resolvePhotoUrl } from '@/lib/photoUrl';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (s: string) => UUID_RE.test(s);

/* ---------- Saved Routes ---------- */
export async function dbLoadSavedRoutes(userId: string): Promise<SavedRoute[]> {
  const { data, error } = await supabase
    .from('saved_routes')
    .select('id, payload, completed_at, saved_at')
    .eq('user_id', userId)
    .order('saved_at', { ascending: false });
  if (error || !data) return [];
  return data.map((row: any) => ({
    ...(row.payload as GeneratedRoute),
    id: row.id,
    completedAt: row.completed_at || undefined,
    savedAt: row.saved_at,
  }));
}

export async function dbUpsertSavedRoute(userId: string, route: GeneratedRoute, completed?: boolean) {
  // A generated route (`r_<timestamp>`) carries its row id in `savedId` after
  // the first save (see savedIdOf in the store); one opened from the saved
  // list already has the row id as its own. Either way, update — don't insert.
  const rowId = (route as GeneratedRoute & { savedId?: string }).savedId || route.id;
  const id = isUuid(rowId) ? rowId : undefined;
  const payload: any = {
    user_id: userId,
    name: route.name,
    city: route.city,
    transport: route.transport,
    daypart: route.daypart,
    payload: route as any,
    completed_at: completed ? new Date().toISOString() : null,
  };
  if (id) payload.id = id;
  const { data, error } = await supabase
    .from('saved_routes')
    .upsert(payload, { onConflict: 'id' })
    .select('id')
    .single();
  if (error) console.warn('[dbSync] saved_routes upsert', error.message);
  return data?.id as string | undefined;
}

export async function dbDeleteSavedRoute(id: string) {
  if (!isUuid(id)) return;
  const { error } = await supabase.from('saved_routes').delete().eq('id', id);
  if (error) console.warn('[dbSync] saved_routes delete', error.message);
}

/* ---------- Wishlist / Picks (share shape) ---------- */
type Bucket = 'wishlist' | 'picks';

export async function dbLoadPoiBucket(userId: string, bucket: Bucket): Promise<RouteStop[]> {
  const { data, error } = await supabase
    .from(bucket)
    .select('poi_id, pois(*)')
    .eq('user_id', userId);
  if (error || !data) return [];
  return data
    .map((row: any) => {
      const p = row.pois;
      if (!p) return null;
      return {
        id: p.id,
        name: p.name,
        time: '',
        category: p.category || 'Place',
        mood: p.mood || 'Curious',
        distance: '',
        rating: p.rating ? Number(p.rating) : 4.5,
        reviews: p.reviews ?? 0,
        description: p.description || '',
        highlights: p.highlights || [],
        openingHours: p.opening_hours || '',
        crowdLevel: p.crowd_level || 'Moderate',
        imageQuery: (p.category || 'place').toLowerCase(),
        photoUrl: resolvePhotoUrl(p.photo_url),
        lat: p.lat,
        lng: p.lng,
        type: p.type,
      } as RouteStop;
    })
    .filter(Boolean) as RouteStop[];
}

export async function dbAddToBucket(userId: string, bucket: Bucket, poiId: string) {
  if (!isUuid(poiId)) return; // mock POI — skip DB
  const { error } = await supabase
    .from(bucket)
    .insert({ user_id: userId, poi_id: poiId } as any);
  if (error && !error.message.includes('duplicate')) console.warn(`[dbSync] ${bucket} add`, error.message);
}

export async function dbRemoveFromBucket(userId: string, bucket: Bucket, poiId: string) {
  if (!isUuid(poiId)) return;
  const { error } = await supabase
    .from(bucket)
    .delete()
    .eq('user_id', userId)
    .eq('poi_id', poiId);
  if (error) console.warn(`[dbSync] ${bucket} remove`, error.message);
}
