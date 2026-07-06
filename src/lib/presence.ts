// ROUTTE Passport — Phase 2 Base Mode + city presence.
import { supabase } from '@/integrations/supabase/client';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);
const from = supabase.from.bind(supabase) as typeof supabase.from;

export const NOMAD_CITIES = ['Chiang Mai', 'Bangkok', 'Phuket', 'Koh Phangan', 'Pai', 'Krabi'];

export interface MyBase { city: string; base_until: string | null; visible: boolean }
export interface PresenceMember { user_id: string; is_me: boolean; name: string; icons: string[] }
export interface CityPresence { count: number; members: PresenceMember[] }

export async function getMyBase(userId: string): Promise<MyBase | null> {
  const { data } = await from('nomad_presence')
    .select('city,base_until,visible').eq('user_id', userId).maybeSingle();
  return (data as MyBase) || null;
}

export async function setBase(city: string, until: string | null, visible: boolean): Promise<{ ok: boolean; reason?: string }> {
  const { data, error } = await rpc('set_base', { p_city: city, p_until: until, p_visible: visible });
  if (error) return { ok: false, reason: error.message };
  return data;
}

export async function getCityPresence(city: string): Promise<CityPresence> {
  const { data, error } = await rpc('city_presence', { p_city: city });
  if (error || !data) return { count: 0, members: [] };
  return data as CityPresence;
}

export async function wave(toUser: string): Promise<{ ok: boolean; reason?: string }> {
  const { data, error } = await rpc('wave', { p_to: toUser });
  if (error) return { ok: false, reason: error.message };
  return data;
}
