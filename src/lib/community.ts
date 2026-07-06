// ROUTTE Passport — Phase 2 community layer.
import { supabase } from '@/integrations/supabase/client';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
const from = supabase.from.bind(supabase) as typeof supabase.from;

export interface Community {
  id: string;
  slug: string;
  name: string;
  icon: string;
  type: string;                 // nomad_group | association | corporate | city
  description: string | null;
  join_policy: 'open' | 'code' | 'domain';
  email_domain: string | null;
  joined: boolean;
}

export interface ActivityItem {
  id: string;
  kind: 'join' | 'redeem';
  title: string;
  subtitle: string;
  icon: string;
  at: string;
}

export async function getCommunities(userId: string): Promise<Community[]> {
  const [{ data: comms }, { data: mine }] = await Promise.all([
    from('communities').select('id,slug,name,icon,type,description,join_policy,email_domain').eq('status', 'active').order('created_at'),
    from('user_badges').select('badges(community_id)').eq('user_id', userId),
  ]);
  const joined = new Set(
    (mine || []).map((r: any) => r.badges?.community_id).filter(Boolean) as string[],
  );
  return ((comms || []) as any[]).map((c) => ({ ...c, joined: joined.has(c.id) }));
}

export async function joinCommunity(id: string, code?: string): Promise<{ ok: boolean; reason?: string; name?: string; icon?: string }> {
  const { data, error } = await rpc('join_community', { p_community_id: id, p_code: code ?? null });
  if (error) return { ok: false, reason: error.message };
  return data;
}

export async function leaveCommunity(id: string): Promise<{ ok: boolean; reason?: string }> {
  const { data, error } = await rpc('leave_community', { p_community_id: id });
  if (error) return { ok: false, reason: error.message };
  return data;
}

export const REASON: Record<string, string> = {
  bad_code: 'That code is not valid for this community.',
  bad_domain: 'Your email domain does not match this community.',
  not_found: 'Community not found.',
  no_badge: 'This community has no badge configured yet.',
};

/** Merge community joins + redemptions into one reverse-chronological timeline. */
export async function getActivity(userId: string): Promise<ActivityItem[]> {
  const [{ data: badges }, { data: reds }] = await Promise.all([
    from('user_badges')
      .select('created_at, badges(name, icon, source)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    from('redemptions')
      .select('id, value_desc, created_at, status, pois(name, city)')
      .eq('user_id', userId)
      .in('status', ['confirmed', 'verified'])
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  const items: ActivityItem[] = [];
  ((badges || []) as any[]).forEach((b, i) => {
    if (b.badges?.source === 'community') {
      items.push({
        id: `join-${i}`, kind: 'join', icon: b.badges.icon || '🎫',
        title: `Joined ${b.badges.name}`, subtitle: 'Community', at: b.created_at,
      });
    }
  });
  ((reds || []) as any[]).forEach((r) => {
    items.push({
      id: `redeem-${r.id}`, kind: 'redeem', icon: '🎟️',
      title: `${r.value_desc || 'Perk'} at ${r.pois?.name ?? 'a venue'}`,
      subtitle: r.pois?.city || 'Redeemed', at: r.created_at,
    });
  });

  return items.sort((a, b) => b.at.localeCompare(a.at));
}
