import { useEffect, useRef, useState } from 'react';
import { X, Send, Loader2, Headset } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '@/integrations/supabase/client';
import {
  getMyThread, getMessages, sendSupport, markSupportRead, type SupportMsg,
} from '@/lib/support';

/**
 * Support chat for members & merchants. One open thread per user; messages sync
 * live and admins reply from the back-office. `app` tags the thread so admins
 * can tell a traveller from a partner.
 */
const SupportChat = ({ open, onClose, app = 'member' }: { open: boolean; onClose: () => void; app?: 'member' | 'merchant' }) => {
  const { t } = useTranslation();
  const [msgs, setMsgs] = useState<SupportMsg[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const scrollDown = () => setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);

  // Load thread + messages when opened.
  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      setLoading(true);
      const t = await getMyThread(app);
      if (!active) return;
      if (t) {
        setThreadId(t.id);
        setMsgs(await getMessages(t.id));
        markSupportRead(t.id).catch(() => {});
      } else {
        setThreadId(null);
        setMsgs([]);
      }
      setLoading(false);
      scrollDown();
    })();
    return () => { active = false; };
  }, [open, app]);

  // Live updates for this thread (admin replies land instantly).
  useEffect(() => {
    if (!open || !threadId) return;
    const ch = supabase
      .channel(`support:${threadId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'support_messages', filter: `thread_id=eq.${threadId}` },
        (p) => {
          const m = p.new as SupportMsg;
          setMsgs((prev) => prev.some((x) => x.id === m.id) ? prev : [...prev, m]);
          if (m.from_admin) markSupportRead(threadId).catch(() => {});
          scrollDown();
        })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [open, threadId]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setText('');
    // optimistic
    const optimistic: SupportMsg = { id: `tmp-${Date.now()}`, thread_id: threadId || 'new', from_admin: false, body, created_at: new Date().toISOString() };
    setMsgs((m) => [...m, optimistic]);
    scrollDown();
    const tid = await sendSupport(body, app);
    setSending(false);
    if (tid && !threadId) setThreadId(tid);
    if (tid) setMsgs(await getMessages(tid));
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] bg-foreground/50 backdrop-blur-sm flex items-end md:items-center justify-center" onClick={onClose}>
      <div
        className="w-full max-w-[480px] h-[85vh] md:h-[600px] bg-card rounded-t-3xl md:rounded-3xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="flex items-center gap-3 px-5 py-4 border-b border-border shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center"><Headset className="w-4.5 h-4.5" /></div>
          <div className="flex-1">
            <p className="text-sm font-display font-bold text-foreground">{t('support.title')}</p>
            <p className="text-[11px] text-muted-foreground">{t('support.replyTime')}</p>
          </div>
          <button onClick={onClose} aria-label={t('common.close')} className="w-8 h-8 rounded-full surface-2 flex items-center justify-center text-muted-foreground"><X className="w-4 h-4" /></button>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2.5">
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
          ) : msgs.length === 0 ? (
            <div className="text-center py-10 px-6">
              <div className="w-12 h-12 rounded-2xl bg-accent/10 text-accent flex items-center justify-center mx-auto mb-3"><Headset className="w-6 h-6" /></div>
              <p className="text-sm font-display font-bold text-foreground">{t('support.emptyTitle')}</p>
              <p className="text-[12px] text-muted-foreground mt-1">{t('support.emptyBody')}</p>
            </div>
          ) : msgs.map((m) => (
            <div key={m.id} className={`flex ${m.from_admin ? 'justify-start' : 'justify-end'}`}>
              <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${m.from_admin ? 'surface-2 border border-border text-foreground rounded-bl-md' : 'bg-gradient-accent text-accent-foreground rounded-br-md'}`}>
                {m.from_admin && <p className="text-[9px] font-mono-data uppercase tracking-wider text-accent mb-0.5">{t('support.team')}</p>}
                <p className="whitespace-pre-wrap leading-snug">{m.body}</p>
              </div>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="border-t border-border p-3 shrink-0 safe-area-bottom">
          <div className="flex items-end gap-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              rows={1}
              placeholder={t('support.placeholder')}
              className="flex-1 resize-none max-h-28 rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
            <button onClick={send} disabled={!text.trim() || sending}
              className="w-11 h-11 rounded-2xl bg-gradient-accent text-accent-foreground flex items-center justify-center disabled:opacity-40 shrink-0">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SupportChat;
