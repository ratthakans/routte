// ROUTTE Passport — gamification client (level / XP / achievements).
import { supabase } from '@/integrations/supabase/client';

const rpc = (name: string, args?: Record<string, unknown>) => (supabase.rpc as any)(name, args);

export interface Achievement { code: string; name: string; icon: string; description: string | null; earned: boolean }
export interface PassportProgress {
  level: number; xp: number; level_min: number; level_max: number;
  trips: number; cities: number; stamps: number;
  achievements: Achievement[];
}
export interface NewAchievement { code: string; name: string; icon: string; xp: number }

export async function getPassportProgress(): Promise<PassportProgress | null> {
  const { data, error } = await rpc('passport_progress');
  if (error || !data || !data.level) return null;
  return data as PassportProgress;
}

/** Grant any newly-earned achievements; returns the freshly earned ones. */
export async function awardAchievements(): Promise<NewAchievement[]> {
  const { data, error } = await rpc('award_achievements');
  if (error || !Array.isArray(data)) return [];
  return data as NewAchievement[];
}
