// POI interaction logging → public.poi_interactions.
// Feeds city_poi_trends (popularity ranking used by generate-route) and the
// admin partner-stats dashboards. Fire-and-forget: never blocks UX.
import { supabase } from '@/integrations/supabase/client';

export type PoiInteraction =
  | 'viewed' | 'picked' | 'wishlisted' | 'visited' | 'skipped' | 'affiliate_click'
  // shown: the stop appeared in a generated Routte · routed: someone set off on it
  | 'shown' | 'routed';

type PoiLike = { id?: string; dbId?: string; placeId?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Convention used by city_poi_trends / get_poi_partner_stats:
//   'db:<pois.id uuid>'  for catalog POIs
//   'gp:<google placeId>' for discovered places
export const interactionPoiId = (p: PoiLike): string | null => {
  if (p.dbId) return `db:${p.dbId}`;
  if (p.id && UUID_RE.test(p.id)) return `db:${p.id}`;
  // Stops from generate-route already carry the prefixed key ('db:<uuid>')
  // as their placeId. Prefixing it again wrote 'gp:db:<uuid>', a key nothing
  // matches — so every visit to a catalog venue was lost to its stats.
  if (p.placeId?.startsWith('db:') || p.placeId?.startsWith('gp:')) return p.placeId;
  if (p.placeId) return `gp:${p.placeId}`;
  return null;
};

export const logPoiInteraction = async (
  p: PoiLike,
  action: PoiInteraction,
  city?: string | null,
): Promise<void> => {
  try {
    const poi_id = interactionPoiId(p);
    if (!poi_id) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from('poi_interactions').insert({
      user_id: user.id,
      poi_id,
      action,
      city: city ? city.split(',')[0].trim() : null,
    });
  } catch { /* telemetry only */ }
};
