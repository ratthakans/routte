// Sample local stories — written by curate-city (mode 'samples') so people can
// imagine what a finished place looks like. NOT a local's words: they live
// only in pois.source_data.sample_story, are always shown under the label
// "Sample story · not from this place yet" (components/SampleStory.tsx), and
// are never shown where a real local story exists. Nothing that ranks,
// rewards, counts or badges a place may read them — keep using
// hasLocalKnowledge / the story columns for that.
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { chunk, type WriteupLang } from '@/lib/interimWriteups';

export interface SampleStoryText {
  story: string;
  hostRole?: string;
  bestMoment?: string;
  orderThis?: string;
  insiderTip?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REAL = ['story', 'host_name', 'insider_tip', 'order_this', 'best_moment'] as const;

/** Did a local already say something here (the real columns)? Then no sample, ever. */
export const rowHasRealStory = (r: Record<string, unknown> | null | undefined): boolean =>
  !!r && REAL.some((k) => typeof r[k] === 'string' && (r[k] as string).trim().length > 0);

/** The poi id behind a route stop ('db:<uuid>' placeId) or an Explore item (uuid id). */
export const poiIdOf = (s: { id?: string | null; placeId?: string | null } | null | undefined): string | null => {
  const p = s?.placeId || '';
  if (p.startsWith('db:') && UUID.test(p.slice(3))) return p.slice(3);
  return s?.id && UUID.test(s.id) ? s.id : null;
};

const str = (v: unknown, max: number): string | undefined =>
  typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, max) : undefined;

/** One language of a stored sample, trimmed to the known fields; null when there is no story. */
export function cleanSample(raw: unknown, lang: WriteupLang): SampleStoryText | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const langs = (r.lang && typeof r.lang === 'object') ? r.lang as Record<string, unknown> : {};
  const pick = (langs[lang] && typeof langs[lang] === 'object') ? langs[lang] as Record<string, unknown>
    : lang === 'en' ? r : null;
  if (!pick) return null;
  const story = str(pick.story, 400);
  if (!story) return null;
  return {
    story,
    hostRole: str(pick.host_role, 80),
    bestMoment: str(pick.best_moment, 200),
    orderThis: str(pick.order_this, 200),
    insiderTip: str(pick.insider_tip, 240),
  };
}

// Per session: poi id → the raw stored sample, or null once we know there is none
// (or a real story exists).
const cache = new Map<string, unknown | null>();

/** Seed the cache from rows already read with source_data (usePOIs selects '*'). */
export function primeSampleStories(rows: Array<Record<string, unknown>>): void {
  for (const r of rows) {
    const id = typeof r?.id === 'string' ? r.id : null;
    if (!id || !UUID.test(id)) continue;
    const sd = r.source_data && typeof r.source_data === 'object' ? r.source_data as Record<string, unknown> : null;
    cache.set(id, rowHasRealStory(r) ? null : (sd?.sample_story ?? null));
  }
}

/** Fill the cache for these poi ids (≤ 100 per request); failures are silent — no sample shown. */
export async function loadSampleStories(ids: string[]): Promise<void> {
  const missing = [...new Set(ids)].filter((id) => UUID.test(id) && !cache.has(id));
  await Promise.all(chunk(missing).map(async (part) => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- generated types lag source_data paths
      const { data, error } = await (supabase as any)
        .from('pois')
        .select('id,story,host_name,insider_tip,order_this,best_moment,sample:source_data->sample_story')
        .in('id', part);
      if (error || !Array.isArray(data)) return; // uncached — a later visit retries
      const found = new Map<string, unknown>(data.map((r: Record<string, unknown>) => [String(r.id), rowHasRealStory(r) ? null : (r.sample ?? null)]));
      for (const id of part) cache.set(id, found.get(id) ?? null);
    } catch { /* offline — show nothing */ }
  }));
}

export const cachedSampleStory = (id: string | null | undefined, lang: WriteupLang): SampleStoryText | null =>
  id ? cleanSample(cache.get(id), lang) : null;

/** The sample for one poi id in this language (null while loading or when there is none). */
export function useSampleStory(id: string | null | undefined, lang: WriteupLang): SampleStoryText | null {
  const [, setVersion] = useState(0);
  useEffect(() => {
    if (!id || cache.has(id)) return;
    let off = false;
    loadSampleStories([id]).then(() => { if (!off) setVersion((v) => v + 1); });
    return () => { off = true; };
  }, [id]);
  return cachedSampleStory(id, lang);
}

/** test hook */
export const _clearSampleCache = () => cache.clear();
