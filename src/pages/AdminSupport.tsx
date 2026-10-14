import { useEffect, useRef, useState, useCallback } from 'react';
import { Loader2, Send, Store, User as UserIcon } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import {
  getMessages, adminReplySupport, markSupportRead,
  type SupportThread, type SupportMsg,
} from '@/lib/support';

const THREADS_PAGE = 200;

const AdminSupport = () => {
  const [threads, setThreads] = useState<SupportThread[]>([]);
  const [active, setActive] = useState<SupportThread | null>(null);
  const [msgs, setMsgs] = useState<SupportMsg[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [threadTotal, setThreadTotal] = useState<number | null>(null);
  const [threadLimit, setThreadLimit] = useState(THREADS_PAGE);
  const endRef = useRef<HTMLDivElement>(null);
  // The thread the admin is looking at right now — a slow getMessages for a
  // thread they've already clicked away from must not overwrite this one.
  const activeIdRef = useRef<string | null>(null);
  const scrollDown = () => setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);

  // Newest first, a page at a time, with the true total so a capped list says so.
  const loadThreads = useCallback(async () => {
    const { data, error, count } = await (supabase.from as any)('support_threads').select('*', { count: 'exact' })
      .order('last_message_at', { ascending: false }).limit(threadLimit);
    if (error) toast.error(error.message);
    else { setThreads((data as SupportThread[]) || []); setThreadTotal(count ?? null); }
    setLoading(false);
  }, [threadLimit]);
  useEffect(() => { loadThreads(); }, [loadThreads]);

  // Any new message anywhere → refresh the thread list ordering/unread badges.
  useEffect(() => {
    const ch = supabase.channel('admin-support')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_threads' }, () => loadThreads())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [loadThreads]);

  const openThread = async (t: SupportThread) => {
    setActive(t);
    activeIdRef.current = t.id;
    setMsgs([]);
    const m = await getMessages(t.id);
    if (activeIdRef.current !== t.id) return;
    setMsgs(m);
    markSupportRead(t.id).catch(() => {});
    setThreads((prev) => prev.map((x) => x.id === t.id ? { ...x, unread_admin: false } : x));
    scrollDown();
  };

  // Live messages for the open thread.
  useEffect(() => {
    if (!active) return;
    const ch = supabase.channel(`admin-thread:${active.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages', filter: `thread_id=eq.${active.id}` },
        (p) => { const m = p.new as SupportMsg; setMsgs((prev) => prev.some((x) => x.id === m.id) ? prev : [...prev, m]); scrollDown(); })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [active]);

  const reply = async () => {
    const body = text.trim();
    if (!body || !active || sending) return;
    setSending(true); setText('');
    setMsgs((m) => [...m, { id: `tmp-${Date.now()}`, thread_id: active.id, from_admin: true, body, created_at: new Date().toISOString() }]);
    scrollDown();
    const threadId = active.id;
    const ok = await adminReplySupport(threadId, body);
    if (!ok) {
      toast.error('Reply not sent — try again');
      // Give the draft back unless they've already started typing something new.
      setText((cur) => (cur.trim() ? cur : body));
    }
    const fresh = await getMessages(threadId);
    if (activeIdRef.current === threadId) setMsgs(fresh);
    setSending(false);
  };

  const shortId = (id: string) => id.slice(0, 8);

  return (
    <div className="w-full">
      <div className="mb-5">
        <p className="text-[10px] font-mono-data uppercase tracking-[0.2em] text-accent mb-1">Support</p>
        <h1 className="font-display font-bold text-3xl text-foreground">Support Chat</h1>
        <p className="text-sm text-muted-foreground mt-1">Conversations from members and partners — reply in real time.</p>
      </div>

      {loading ? (
        <div className="text-center py-16 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline" /></div>
      ) : (
        <div className="grid md:grid-cols-[300px_1fr] gap-4 h-[70vh]">
          {/* Thread list */}
          <div className="rounded-2xl border hairline surface-1 overflow-y-auto">
            {threads.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-10 px-4">No conversations yet.</p>
            ) : threads.map((t) => (
              <button key={t.id} onClick={() => openThread(t)}
                className={`w-full text-left px-4 py-3 border-b border-border/50 flex items-center gap-3 transition-colors ${active?.id === t.id ? 'bg-secondary/60' : 'hover:bg-secondary/30'}`}>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${t.app === 'merchant' ? 'bg-amber-500/15 text-amber-400' : 'bg-accent/15 text-accent'}`}>
                  {t.app === 'merchant' ? <Store className="w-4 h-4" /> : <UserIcon className="w-4 h-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground truncate">{t.app === 'merchant' ? 'Partner' : 'Member'} · {shortId(t.user_id)}</p>
                  <p className="text-[11px] text-muted-foreground">{new Date(t.last_message_at).toLocaleString()}</p>
                </div>
                {t.unread_admin && <span className="w-2 h-2 rounded-full bg-accent shrink-0" />}
              </button>
            ))}
            {threadTotal !== null && threadTotal > threads.length && (
              <div className="px-4 py-3 text-[11px] text-muted-foreground flex items-center justify-between gap-2">
                <span>Showing {threads.length} of {threadTotal}</span>
                <button onClick={() => setThreadLimit((n) => n + THREADS_PAGE)} className="font-semibold text-accent">Load more</button>
              </div>
            )}
          </div>

          {/* Conversation */}
          <div className="rounded-2xl border hairline surface-1 flex flex-col overflow-hidden">
            {!active ? (
              <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">Select a conversation</div>
            ) : (
              <>
                <div className="px-4 py-3 border-b border-border flex items-center gap-2 shrink-0">
                  <span className={`text-[10px] font-mono-data uppercase tracking-wider px-2 py-0.5 rounded-full ${active.app === 'merchant' ? 'bg-amber-500/15 text-amber-400' : 'bg-accent/15 text-accent'}`}>{active.app}</span>
                  <span className="text-sm text-foreground">{shortId(active.user_id)}</span>
                </div>
                <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                  {msgs.map((m) => (
                    <div key={m.id} className={`flex ${m.from_admin ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${m.from_admin ? 'bg-gradient-accent text-accent-foreground rounded-br-md' : 'surface-2 border border-border text-foreground rounded-bl-md'}`}>
                        <p className="whitespace-pre-wrap leading-snug">{m.body}</p>
                      </div>
                    </div>
                  ))}
                  <div ref={endRef} />
                </div>
                <div className="border-t border-border p-3 shrink-0 flex items-end gap-2">
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); reply(); } }}
                    placeholder="Reply…" className="flex-1 resize-none max-h-28 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
                  <button onClick={reply} disabled={!text.trim() || sending} className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center disabled:opacity-40 shrink-0">
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminSupport;
