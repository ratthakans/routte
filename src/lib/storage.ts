// ROUTTE — image uploads to Supabase Storage (avatars, event covers).
import { supabase } from '@/integrations/supabase/client';

function ext(file: File): string {
  const m = file.name.match(/\.([a-zA-Z0-9]+)$/);
  return (m ? m[1] : 'jpg').toLowerCase();
}

async function uploadTo(bucket: string, userId: string, file: File): Promise<string> {
  // path prefix must be the uid so storage RLS ("owner-scoped writes") passes.
  const path = `${userId}/${Date.now()}.${ext(file)}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600', upsert: true, contentType: file.type || 'image/jpeg',
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const url = await uploadTo('avatars', userId, file);
  // upsert so a missing profiles row can't silently swallow the write
  await supabase.from('profiles').upsert({ user_id: userId, avatar_url: url }, { onConflict: 'user_id' });
  return url;
}

export async function uploadEventCover(userId: string, file: File): Promise<string> {
  return uploadTo('event-covers', userId, file);
}
