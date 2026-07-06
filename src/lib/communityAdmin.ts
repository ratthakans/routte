// ROUTTE Merchant — community admin (self-serve events + member counts).
import { supabase } from '@/integrations/supabase/client';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
const from = supabase.from.bind(supabase) as typeof supabase.from;

export interface AdminCommunity { id: string; slug: string; name: string; icon: string; members: number }
export interface CommEvent { id: string; title: string; starts_at: string; location_text: string | null; capacity: number | null; status: string; members_only: boolean; cover_url: string | null }
export interface CommunityBadge { id: string; name: string; icon: string; design: Record<string, unknown> | null }

export async function getMyAdminCommunities(userId: string): Promise<AdminCommunity[]> {
  const { data } = await from('community_admins').select('communities(id,slug,name,icon)').eq('user_id', userId);
  const out: AdminCommunity[] = [];
  for (const r of (data || []) as any[]) {
    const c = r.communities;
    if (!c) continue;
    const { data: n } = await rpc('community_member_count', { _community_id: c.id });
    out.push({ id: c.id, slug: c.slug, name: c.name, icon: c.icon, members: (n as number) ?? 0 });
  }
  return out;
}

export async function getCommunityEvents(communityId: string): Promise<CommEvent[]> {
  const { data } = await from('events')
    .select('id,title,starts_at,location_text,capacity,status,required_badges,cover_url')
    .eq('community_id', communityId).order('starts_at', { ascending: false });
  return ((data || []) as any[]).map((e) => ({ ...e, members_only: (e.required_badges || []).length > 0 }));
}

export async function createCommunityEvent(
  communityId: string,
  p: { title: string; starts_at: string; location_text: string; capacity: number | null; membersOnly: boolean; cover_url?: string | null },
): Promise<{ ok: boolean; error?: string }> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Not signed in.' };

  let required: string[] = [];
  if (p.membersOnly) {
    const { data: badge } = await from('badges').select('id').eq('community_id', communityId).eq('source', 'community').maybeSingle();
    if (badge?.id) required = [badge.id];
  }
  const { error } = await from('events').insert({
    community_id: communityId,
    created_by: user.id,
    title: p.title,
    starts_at: p.starts_at,
    location_text: p.location_text || null,
    capacity: p.capacity,
    cover_url: p.cover_url || null,
    required_badges: required,
    status: 'published',
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function getCommunityBadge(communityId: string): Promise<CommunityBadge | null> {
  const { data } = await from('badges')
    .select('id,name,icon,design').eq('community_id', communityId).eq('source', 'community').maybeSingle();
  return (data as CommunityBadge) ?? null;
}

export async function saveBadgeDesign(
  badgeId: string, p: { name: string; icon: string; design: Record<string, unknown> },
): Promise<{ ok: boolean; error?: string }> {
  const { error } = await rpc('set_badge_design', {
    p_badge_id: badgeId, p_name: p.name, p_icon: p.icon, p_design: p.design,
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

export interface Corporate { seats_total: number; seats_used: number; tier_granted: string | null }

export async function getCorporate(communityId: string): Promise<Corporate | null> {
  const { data: acc } = await from('corporate_accounts').select('seats_total,tier_granted,active').eq('community_id', communityId).maybeSingle();
  if (!acc || !acc.active) return null;
  const { data: used } = await rpc('corporate_seats_used', { _community_id: communityId });
  return { seats_total: acc.seats_total, seats_used: (used as number) ?? 0, tier_granted: acc.tier_granted };
}

export async function cancelCommunityEvent(id: string): Promise<{ ok: boolean; error?: string }> {
  const { error } = await from('events').update({ status: 'cancelled' }).eq('id', id);
  return error ? { ok: false, error: error.message } : { ok: true };
}
