import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Send, Sparkles, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { haptic } from '@/lib/haptic';
import { useRouteStore, autoDaypart } from '@/stores/useRouteStore';

type Msg = { role: 'user' | 'assistant'; content: string };

const Concierge = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const SUGGESTIONS = [t('concierge.s1'), t('concierge.s2'), t('concierge.s3'), t('concierge.s4')];
  const { lastLocation, transport, interests, mood } = useRouteStore();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  // A question typed on Home ("Or tell Routte in your own words") arrives in
  // router state and is sent once — state, not the URL, so it is not replayed
  // by a reload or left in history.
  const routerLocation = useLocation();
  const handoff = useRef<string | null>(((routerLocation.state as any)?.ask as string) || null);

  // Load past conversation (own rows; silently empty if none / not permitted).
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from('concierge_messages')
        .select('role, content')
        .order('created_at', { ascending: true })
        .limit(50);
      if (data) {
        setMessages(data.filter((m: any) => m.role === 'user' || m.role === 'assistant') as Msg[]);
      }
    })();
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, sending]);

  const send = async (text: string) => {
    const msg = text.trim();
    if (!msg || sending) return;
    haptic('light');
    setInput('');
    setMessages((m) => [...m, { role: 'user', content: msg }]);
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('concierge', { body: { message: msg } });
      if (error) throw error;
      const reply = (data as any)?.reply || t('concierge.errorReply');
      setMessages((m) => [...m, { role: 'assistant', content: reply }]);
      haptic('light');
    } catch {
      setMessages((m) => [...m, { role: 'assistant', content: t('concierge.errorConnect') }]);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    const q = handoff.current;
    if (!q) return;
    handoff.current = null;
    navigate('.', { replace: true, state: null });
    void send(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex flex-col h-dvh bg-background text-foreground">
      {/* Header */}
      <header className="flex items-center gap-3 px-4 pb-3 border-b border-border/60 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/home'))}
          className="p-2 -ml-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-accent flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-accent-foreground" />
          </div>
          <div>
            <div className="text-sm font-display font-bold leading-tight">{t('concierge.title')}</div>
            <div className="text-[10px] text-muted-foreground">{t('concierge.subtitle')}</div>
          </div>
        </div>
      </header>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.length === 0 && (
          <div className="flex flex-col items-center text-center gap-4 pt-12">
            <div className="w-14 h-14 rounded-2xl bg-gradient-accent flex items-center justify-center">
              <Sparkles className="w-7 h-7 text-accent-foreground" />
            </div>
            <div>
              <h2 className="text-lg font-display font-bold">{t('concierge.emptyTitle')}</h2>
              <p className="text-sm text-muted-foreground mt-1">{t('concierge.emptySub')}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2 max-w-sm mt-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)}
                  className="px-3 py-1.5 rounded-full border border-border/60 text-xs text-muted-foreground hover:border-accent hover:text-foreground transition-colors">
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${
              m.role === 'user'
                ? 'bg-accent text-accent-foreground rounded-br-md'
                : 'bg-card border border-border/60 text-foreground rounded-bl-md'
            }`}>
              {m.content}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex justify-start">
            <div className="bg-card border border-border/60 rounded-2xl rounded-bl-md px-4 py-3">
              <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
            </div>
          </div>
        )}

        {/* After the AI answers, offer the one-tap bridge into the product */}
        {!sending && messages.length > 0 && messages[messages.length - 1].role === 'assistant' && (
          <div className="flex justify-start pl-1">
            <button
              onClick={() => {
                haptic('light');
                navigate('/generating', {
                  state: { location: lastLocation, transport, interests, mood, daypart: autoDaypart() },
                });
              }}
              className="px-3.5 py-2 rounded-full bg-gradient-accent text-accent-foreground text-xs font-bold shadow-lg shadow-accent/25 active:scale-95 transition-transform"
            >
              {t('concierge.planCta')}
            </button>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <div className="shrink-0 border-t border-border/60 px-3 py-2.5 safe-area-bottom">
        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-center gap-2">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('concierge.placeholder')}
            className="flex-1 h-11 rounded-2xl border border-border/60 bg-card/40 px-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          <button type="submit" disabled={!input.trim() || sending}
            className="w-11 h-11 rounded-2xl bg-accent text-accent-foreground flex items-center justify-center disabled:opacity-40 active:scale-95 transition-transform">
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};

export default Concierge;
