// ROUTTE — work-spot layer.
import { supabase } from '@/integrations/supabase/client';

const from = supabase.from.bind(supabase) as typeof supabase.from;

export interface WorkSpot {
  id: string;
  name: string;
  city: string;
  area: string | null;
  wifi_mbps: number | null;
  has_power: boolean;
  noise: 'quiet' | 'moderate' | 'lively' | null;
  price_band: string | null;
  open_hour: number | null;
  close_hour: number | null;
  vibe: string | null;
  // derived
  openNow: boolean;
  focusScore: number; // higher = better for deep work right now
}

const nowHourBangkok = () => {
  // device local ~= Bangkok for Thai users; fall back to UTC+7 explicitly
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Bangkok', hour: 'numeric', hour12: false }).formatToParts(new Date());
  return parseInt(parts.find((p) => p.type === 'hour')?.value ?? '0', 10);
};

function isOpen(o: number | null, c: number | null): boolean {
  if (o == null || c == null) return true;
  if (o === 0 && c === 24) return true;
  const h = nowHourBangkok();
  return h >= o && h < c;
}

export async function getWorkSpots(city: string): Promise<WorkSpot[]> {
  const { data } = await from('work_spots')
    .select('id,name,city,area,wifi_mbps,has_power,noise,price_band,open_hour,close_hour,vibe')
    .eq('city', city).eq('status', 'active');

  const rows = (data || []) as any[];
  return rows.map((s) => {
    const openNow = isOpen(s.open_hour, s.close_hour);
    // Focus score: fast wifi + power + quiet + open now
    let score = 0;
    if (openNow) score += 3;
    score += Math.min(3, Math.round((s.wifi_mbps || 0) / 40)); // up to +3 for wifi
    if (s.has_power) score += 1;
    if (s.noise === 'quiet') score += 2; else if (s.noise === 'lively') score -= 1;
    return { ...s, openNow, focusScore: score } as WorkSpot;
  }).sort((a, b) => b.focusScore - a.focusScore);
}
