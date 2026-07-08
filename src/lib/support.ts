import { supabase } from '@/integrations/supabase/client';

export interface SupportMsg { id: string; thread_id: string; from_admin: boolean; body: string; created_at: string }
export interface SupportThread {
  id: string; user_id: string; app: string; status: string;
  last_message_at: string; unread_admin: boolean; unread_user: boolean; created_at: string;
}

export async function getMyThread(app: 'member' | 'merchant' = 'member'): Promise<SupportThread | null> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await (supabase.from as any)('support_threads').select('*')
    .eq('user_id', user.id).eq('app', app).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return (data as SupportThread) || null;
}

export async function getMessages(threadId: string): Promise<SupportMsg[]> {
  const { data } = await (supabase.from as any)('support_messages').select('*')
    .eq('thread_id', threadId).order('created_at', { ascending: true });
  return (data as SupportMsg[]) || [];
}

export async function sendSupport(body: string, app: 'member' | 'merchant' = 'member'): Promise<string | null> {
  const { data, error } = await (supabase.rpc as never as (n: string, a: unknown) => Promise<{ data: string; error: unknown }>)(
    'support_send', { p_body: body, p_app: app });
  return error ? null : (data as string);
}

export async function markSupportRead(threadId: string): Promise<void> {
  await (supabase.rpc as never as (n: string, a: unknown) => Promise<unknown>)('support_mark_read', { p_thread_id: threadId });
}

// ── admin ──
export async function listSupportThreads(): Promise<SupportThread[]> {
  const { data } = await (supabase.from as any)('support_threads').select('*')
    .order('last_message_at', { ascending: false }).limit(200);
  return (data as SupportThread[]) || [];
}

export async function adminReplySupport(threadId: string, body: string): Promise<boolean> {
  const { error } = await (supabase.rpc as never as (n: string, a: unknown) => Promise<{ error: unknown }>)(
    'support_reply', { p_thread_id: threadId, p_body: body });
  return !error;
}
