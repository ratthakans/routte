// ROUTTE Passport — Phase 2 events / meetups.
import { supabase } from '@/integrations/supabase/client';
import { getTier, getBadges } from '@/lib/passport';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
const from = supabase.from.bind(supabase) as typeof supabase.from;

export interface EventItem {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  location_text: string | null;
  capacity: number | null;
  going: number;          // current RSVP count
  price: number;
  host: string;           // community name
  hostIcon: string;
  cover_url: string | null;
  eligible: boolean;      // may this user RSVP?
  rsvped: boolean;        // has this user RSVP'd?
  lockIcons: string[];    // icons of the badges that unlock it (when not eligible)
}

export async function getEvents(userId: string): Promise<EventItem[]> {
  const tier = await getTier(userId);
  const [{ data: evs }, myBadges, { data: rsvps }, { data: counts }] = await Promise.all([
    from('events')
      .select('id,title,description,starts_at,location_text,capacity,required_badges,price,cover_url, communities(name,icon)')
      .eq('status', 'published')
      .order('starts_at', { ascending: true }),
    getBadges(userId, tier),
    from('event_rsvps').select('event_id').eq('user_id', userId).eq('status', 'going'),
    rpc('event_going_counts'),
  ]);

  const myBadgeIds = new Set(myBadges.map((b) => b.id));
  const iconById = new Map(myBadges.map((b) => [b.id, b.icon]));
  const rsvpSet = new Set((rsvps || []).map((r: any) => r.event_id));
  const goingCount: Record<string, number> = {};
  (counts || []).forEach((r: any) => { goingCount[r.event_id] = Number(r.going) || 0; });

  // fetch icons for any required badges we don't already hold (for the lock label)
  const allReq = new Set<string>();
  ((evs || []) as any[]).forEach((e) => (e.required_badges || []).forEach((b: string) => allReq.add(b)));
  const missing = [...allReq].filter((b) => !iconById.has(b));
  if (missing.length) {
    const { data: bdata } = await from('badges').select('id,icon').in('id', missing);
    (bdata || []).forEach((b: any) => iconById.set(b.id, b.icon));
  }

  return ((evs || []) as any[]).map((e) => {
    const req: string[] = e.required_badges || [];
    const eligible = req.length === 0 || req.some((b) => myBadgeIds.has(b));
    return {
      id: e.id,
      title: e.title,
      description: e.description,
      starts_at: e.starts_at,
      location_text: e.location_text,
      capacity: e.capacity,
      going: goingCount[e.id] || 0,
      price: e.price,
      host: e.communities?.name ?? 'Routte',
      hostIcon: e.communities?.icon ?? '🌐',
      cover_url: e.cover_url ?? null,
      eligible,
      rsvped: rsvpSet.has(e.id),
      lockIcons: eligible ? [] : req.map((b) => iconById.get(b) || '🎫'),
    };
  });
}

export const EVENT_REASON: Record<string, string> = {
  locked: 'This event needs a badge you don’t have yet.',
  full: 'This event is full.',
  not_found: 'Event not found.',
};

export async function rsvpEvent(id: string): Promise<{ ok: boolean; reason?: string }> {
  const { data, error } = await rpc('rsvp_event', { p_event_id: id });
  if (error) return { ok: false, reason: error.message };
  return data;
}

export async function cancelRsvp(id: string): Promise<{ ok: boolean; reason?: string }> {
  const { data, error } = await rpc('cancel_rsvp', { p_event_id: id });
  if (error) return { ok: false, reason: error.message };
  return data;
}

/** Start Stripe checkout for a paid event; returns a URL to redirect to. */
export async function createEventCheckout(eventId: string): Promise<{ url?: string; configured?: boolean; error?: string }> {
  const { invokeFn } = await import('@/lib/invokeFn');
  try {
    return await invokeFn('create-event-checkout', { body: { event_id: eventId } });
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'checkout_failed' };
  }
}
