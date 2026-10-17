// Shared by the POI editor (pages/Admin.tsx) and the First 300 workflow
// (pages/AdminFirst300.tsx): the local-story fields, the writes they make, and
// the poi-photos upload. Authorization stays server-side — pois updates and
// poi-photos writes are admin-only by RLS; nothing here widens that.
import { supabase } from '@/integrations/supabase/client';

/** The words a local gave us. Field limits match the inputs in the editor. */
export interface StoryForm {
  story?: string | null;
  story_source?: string | null;
  host_name?: string | null;
  host_role?: string | null;
  since_year?: number | null;
  best_moment?: string | null;
  order_this?: string | null;
  insider_tip?: string | null;
  avoid_when?: string | null;
  good_for?: string[] | null;
}

export const STORY_LIMITS = {
  story: 1200, host_name: 80, host_role: 80, best_moment: 200, order_this: 200, insider_tip: 280, avoid_when: 200,
} as const;

const clip = (v: string | null | undefined, max: number): string | null => {
  const s = (v || '').trim().slice(0, max);
  return s || null;
};

/** A plausible founding year (CE), or null. A Buddhist-Era year (2400–2700, e.g. 2510) is converted to CE (−543). */
export const cleanSinceYear = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseInt(String(v ?? ''), 10);
  if (!Number.isFinite(n)) return null;
  const raw = Math.trunc(n);
  const year = raw >= 2400 && raw <= 2700 ? raw - 543 : raw;
  return year >= 1700 && year <= new Date().getFullYear() ? year : null;
};

/**
 * The pois columns for the story fields — the same writes the POI editor has
 * always made. `prevStory`/`prevSource` are the row as loaded, so an untouched
 * venue story keeps its source and story_updated_at only moves on a change
 * (that timestamp + text is what the engine fingerprints to retire the
 * interim write-up). `v2` = the table has the Experience v2 columns.
 */
export const storyPayload = (
  form: StoryForm,
  prev: { story?: string | null; story_source?: string | null } | undefined,
  { v2 = true }: { v2?: boolean } = {},
): Record<string, unknown> => {
  const story = clip(form.story, STORY_LIMITS.story) || '';
  const storyChanged = story !== (prev?.story || '').trim();
  const out: Record<string, unknown> = {
    story: story || null,
    // A curator's edit makes it the curator's story; an untouched venue
    // story keeps its source.
    story_source: story ? (storyChanged ? 'curator' : (prev?.story_source || 'curator')) : null,
    host_name: clip(form.host_name, STORY_LIMITS.host_name),
    host_role: clip(form.host_role, STORY_LIMITS.host_role),
    since_year: cleanSinceYear(form.since_year),
    ...(storyChanged ? { story_updated_at: new Date().toISOString() } : {}),
  };
  if (v2) {
    Object.assign(out, {
      best_moment: clip(form.best_moment, STORY_LIMITS.best_moment),
      good_for: (form.good_for || []).slice(0, 4),
      order_this: clip(form.order_this, STORY_LIMITS.order_this),
      insider_tip: clip(form.insider_tip, STORY_LIMITS.insider_tip),
      avoid_when: clip(form.avoid_when, STORY_LIMITS.avoid_when),
    });
  }
  return out;
};

// ---- First 300 status ------------------------------------------------------

const filled = (v: unknown) => typeof v === 'string' && v.trim().length > 0;

/** Someone has been there and written down what a local told them. */
export const hasLocalStory = (p: StoryForm): boolean =>
  filled(p.story) || filled(p.host_name) || filled(p.insider_tip) || filled(p.order_this) || filled(p.best_moment);

/** The interim Google photo, streamed through our place-photo edge function. */
export const isPlacePhotoProxy = (url: string | null | undefined): boolean =>
  !!url && /\/functions\/v1\/place-photo(\?|$)/.test(url);

/** Our own photo: in the poi-photos bucket (or anything that is not the proxy). */
export const hasOwnPhoto = (url: string | null | undefined): boolean => !!url && !isPlacePhotoProxy(url);

export type First300Status = 'not_visited' | 'listened' | 'photo_replaced';

/** Photo replaced wins: it only happens on a visit, story or not. */
export const first300Status = (p: StoryForm & { photo_url?: string | null }): First300Status =>
  hasOwnPhoto(p.photo_url) ? 'photo_replaced' : hasLocalStory(p) ? 'listened' : 'not_visited';

// ---- Photo upload ----------------------------------------------------------

export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'image/gif': 'gif' };

const EXT_TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', gif: 'image/gif' };
/** Some phones hand over HEIC with an empty file.type — fall back to the extension. */
const photoType = (file: File): string | null => {
  if (PHOTO_TYPES[file.type]) return file.type;
  if (file.type) return null;
  return EXT_TYPES[(file.name.split('.').pop() || '').toLowerCase()] || null;
};

/** Why this file can't be a POI photo, or null when it can. */
export const photoFileProblem = (file: File): string | null => {
  if (!photoType(file)) return 'Use a JPEG, PNG, WebP, HEIC or GIF photo.';
  if (file.size > PHOTO_MAX_BYTES) return 'That photo is over 10 MB — export a smaller one.';
  return null;
};

/**
 * Upload to the poi-photos bucket under `<poiId>/<timestamp>.<ext>` and return
 * the public URL. Does not touch the pois row — the caller decides when.
 */
export const uploadPoiPhoto = async (poiId: string, file: File): Promise<string> => {
  const problem = photoFileProblem(file);
  if (problem) throw new Error(problem);
  const type = photoType(file) as string;
  const ext = PHOTO_TYPES[type];
  const safeId = poiId.replace(/[^A-Za-z0-9_-]/g, '') || crypto.randomUUID();
  const path = `${safeId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('poi-photos').upload(path, file, { upsert: true, contentType: type });
  if (error) throw error;
  return supabase.storage.from('poi-photos').getPublicUrl(path).data.publicUrl;
};
