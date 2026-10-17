// Interim writeups — place text written from facts only, shown (labelled as
// preliminary) until a local's story replaces it. Explore reads them straight
// from public.poi_writeups for real places that have no local knowledge yet.
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface InterimWriteup {
  description: string;
  highlights: string[];
  activity?: string;
}

export type WriteupLang = 'th' | 'en';
export const writeupLang = (language?: string | null): WriteupLang => (language || '').startsWith('th') ? 'th' : 'en';

const CHUNK = 100;
// Per session: `${lang}:${poiId}` → the writeup, or null once we know there is none.
const cache = new Map<string, InterimWriteup | null>();
const key = (lang: WriteupLang, id: string) => `${lang}:${id}`;

export const chunk = <T,>(arr: T[], size = CHUNK): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
};

const clean = (r: any): InterimWriteup | null => {
  const description = typeof r?.description === 'string' ? r.description.trim() : '';
  const highlights = Array.isArray(r?.highlights) ? r.highlights.filter((h: unknown) => typeof h === 'string' && h.trim()) : [];
  const activity = typeof r?.activity === 'string' && r.activity.trim() ? r.activity.trim() : undefined;
  return description || highlights.length || activity ? { description, highlights, activity } : null;
};

/** Fill the session cache for these poi ids; failures are silent (the place just shows no text). */
export async function loadInterimWriteups(ids: string[], lang: WriteupLang): Promise<void> {
  const missing = [...new Set(ids)].filter((id) => !cache.has(key(lang, id)));
  await Promise.all(chunk(missing).map(async (part) => {
    try {
      const { data, error } = await (supabase as any)
        .from('poi_writeups')
        .select('poi_id, description, highlights, activity')
        .eq('lang', lang)
        .eq('source', 'interim')
        .in('poi_id', part);
      if (error || !Array.isArray(data)) return; // leave uncached — a later visit retries
      const found = new Map<string, InterimWriteup | null>(data.map((r: any) => [r.poi_id, clean(r)]));
      for (const id of part) cache.set(key(lang, id), found.get(id) ?? null);
    } catch { /* offline or table not there yet — show nothing */ }
  }));
}

export const cachedInterimWriteup = (id: string, lang: WriteupLang) => cache.get(key(lang, id)) ?? undefined;

/**
 * Interim writeups for the given poi ids in the given language. Returns a
 * lookup that re-renders the caller once a fetch lands.
 */
export function useInterimWriteups(ids: string[], lang: WriteupLang): (id: string) => InterimWriteup | undefined {
  const [, setVersion] = useState(0);
  const idsKey = ids.join(',');
  useEffect(() => {
    if (!ids.length) return;
    let off = false;
    loadInterimWriteups(ids, lang).then(() => { if (!off) setVersion((v) => v + 1); });
    return () => { off = true; };
  }, [idsKey, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  return (id: string) => cachedInterimWriteup(id, lang);
}

/** test hook */
export const _clearInterimCache = () => cache.clear();
