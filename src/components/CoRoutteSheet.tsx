import { AnimatePresence, motion } from 'framer-motion';
import { X, Copy, Share2, Users, Heart, Wifi, MapPin } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { useRouteStore } from '@/stores/useRouteStore';
import { normaliseCoRoutteCode } from '@/lib/coRoutteCode';
import { supabase } from '@/integrations/supabase/client';
import { shareContent } from '@/lib/share';
import { track } from '@/lib/analytics';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEscapeKey } from '@/hooks/useEscapeKey';

interface Props {
  open: boolean;
  onClose: () => void;
}

interface Presence {
  user_id: string;
  name: string;
  emoji: string;
  joined_at: string;
}

const EMOJIS = ['🦊', '🐼', '🦁', '🐯', '🐻', '🐨', '🐸', '🐙', '🦄', '🐳'];

const getIdentity = () => {
  let id = localStorage.getItem('routte-uid');
  let name = localStorage.getItem('routte-uname');
  let emoji = localStorage.getItem('routte-uemoji');
  if (!id) { id = crypto.randomUUID(); localStorage.setItem('routte-uid', id); }
  if (!name) { name = 'Traveler ' + Math.floor(Math.random() * 900 + 100); localStorage.setItem('routte-uname', name); }
  if (!emoji) { emoji = EMOJIS[Math.floor(Math.random() * EMOJIS.length)]; localStorage.setItem('routte-uemoji', emoji); }
  return { id, name, emoji };
};

// Deterministic pseudo-position for a given user id (0..1 range on the mini-map).
const positionFor = (uid: string) => {
  let h = 0;
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0;
  return {
    x: 0.15 + ((h % 1000) / 1000) * 0.7,
    y: 0.2 + (((h >>> 10) % 1000) / 1000) * 0.6,
  };
};

const CoRoutteSheet = ({ open, onClose }: Props) => {
  const { t } = useTranslation();
  useEscapeKey(open, onClose);
  const { coRoutteCode, ensureCoRoutteCode } = useRouteStore();
  const [joinCode, setJoinCode] = useState('');
  const [activeCode, setActiveCode] = useState<string | null>(null);
  const [presence, setPresence] = useState<Presence[]>([]);
  const [pings, setPings] = useState<Array<{ id: string; uid: string }>>([]);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const me = useRef(getIdentity()).current;

  useEffect(() => { if (open) ensureCoRoutteCode(); }, [open, ensureCoRoutteCode]);
  useEffect(() => {
    if (open && coRoutteCode && !activeCode) setActiveCode(coRoutteCode);
  }, [open, coRoutteCode, activeCode]);

  useEffect(() => {
    if (!open || !activeCode) return;
    const channel = supabase.channel(`coroutte:${activeCode}`, {
      config: { presence: { key: me.id } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<Presence>();
        setPresence(Object.values(state).flat() as any);
      })
      .on('broadcast', { event: 'ping' }, (payload) => {
        const p = payload.payload as { name: string; emoji: string; uid: string };
        toast(`${p.emoji} ${p.name} sent a heart`, { duration: 2000 });
        const id = crypto.randomUUID();
        setPings((arr) => [...arr, { id, uid: p.uid }]);
        setTimeout(() => setPings((arr) => arr.filter((x) => x.id !== id)), 1600);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            user_id: me.id, name: me.name, emoji: me.emoji,
            joined_at: new Date().toISOString(),
          } as Presence);
        }
      });

    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
      setPresence([]);
    };
  }, [open, activeCode, me.id, me.name, me.emoji]);

  const sendHeart = () => {
    if (!channelRef.current) return;
    channelRef.current.send({
      type: 'broadcast',
      event: 'ping',
      payload: { name: me.name, emoji: me.emoji, uid: me.id },
    });
    const id = crypto.randomUUID();
    setPings((arr) => [...arr, { id, uid: me.id }]);
    setTimeout(() => setPings((arr) => arr.filter((x) => x.id !== id)), 1600);
    toast.success(t('coRoutte.heartSent'));
  };

  const handleCopy = async () => {
    if (!activeCode) return;
    await navigator.clipboard.writeText(activeCode);
    toast.success(t('coRoutte.codeCopied'));
  };

  const handleShare = async () => {
    if (!activeCode) return;
    const text = `Join my ROUTTE — code ${activeCode}. Get the app at https://routte.to`;
    const ok = await shareContent({ title: 'Co-Routte', text });
    if (ok) {
      track('share_completed', { surface: 'coroutte' });
    } else {
      await navigator.clipboard.writeText(text);
      toast.success(t('coRoutte.inviteCopied'));
    }
  };

  const handleJoin = () => {
    // Validated rather than passed straight through: any string at all used to
    // become a channel name, and a mistyped code opens an empty room that is
    // indistinguishable from one nobody has joined yet.
    const code = normaliseCoRoutteCode(joinCode);
    if (!code) { toast.error(t('coRoutte.badCode')); return; }
    setActiveCode(code);
    setJoinCode('');
    toast.success(t('coRoutte.joined', { code }));
  };

  const qrValue = activeCode ? `routte://co/${activeCode}` : 'routte://';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'tween', duration: 0.25 }}
            className="w-full max-w-lg md:max-w-xl bg-card rounded-t-3xl md:rounded-3xl md:my-8 p-5 pb-7 space-y-4 max-h-[92vh] md:max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={t('coRoutte.aria')}
          >
            <div className="flex justify-center"><div className="w-10 h-1 rounded-full bg-border" /></div>

            <div className="flex items-start justify-between">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-coral-light text-accent text-[9px] font-bold uppercase tracking-wider mb-1.5">
                  <Wifi className="w-2.5 h-2.5" /> {t('coRoutte.live', { n: presence.length })}
                </div>
                <h2 className="text-lg font-display font-bold text-foreground">{t('coRoutte.title')}</h2>
                <p className="text-xs text-muted-foreground">
                  {t('coRoutte.room')} <span className="font-mono-data font-bold text-foreground">{activeCode || '—'}</span>
                </p>
              </div>
              <button onClick={onClose} aria-label={t('coRoutte.close')} className="text-muted-foreground p-2 -m-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full"><X className="w-4 h-4" /></button>
            </div>

            {/* QR + Code */}
            <div className="rounded-2xl surface-2 p-4 flex items-center gap-4">
              <div className="w-24 h-24 rounded-xl bg-white p-2 flex items-center justify-center flex-shrink-0">
                <QRCodeSVG value={qrValue} size={80} level="M" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground">{t('coRoutte.yourCode')}</p>
                <p className="text-2xl font-display font-bold text-foreground tracking-wider">{activeCode || '—'}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{t('coRoutte.scanHint')}</p>
              </div>
            </div>

            {/* 3 actions (6/3/1) */}
            <div className="grid grid-cols-3 gap-2">
              <button onClick={handleCopy} className="h-11 rounded-xl border hairline surface-2 flex items-center justify-center gap-1.5 text-xs font-medium text-foreground hover:border-accent/40 transition-colors">
                <Copy className="w-3.5 h-3.5" /> {t('coRoutte.copy')}
              </button>
              <button onClick={sendHeart} className="h-11 rounded-xl border hairline surface-2 flex items-center justify-center gap-1.5 text-xs font-medium text-accent hover:border-accent/40 transition-colors">
                <Heart className="w-3.5 h-3.5" /> {t('coRoutte.heart')}
              </button>
              <button onClick={handleShare} className="h-11 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center gap-1.5 text-xs font-bold glow-accent">
                <Share2 className="w-3.5 h-3.5" /> {t('coRoutte.share')}
              </button>
            </div>

            {/* Join another room */}
            <div className="pt-2 border-t border-border/50">
              <p className="text-[10px] font-mono-data uppercase tracking-wider text-muted-foreground mb-2">{t('coRoutte.joinAnother')}</p>
              <div className="flex gap-2">
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="RTT-XXXXX"
                  className="flex-1 h-11 px-3 rounded-xl bg-background border border-border text-sm font-display font-bold tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-ring/30"
                />
                <button onClick={handleJoin} className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-bold">
                  <Users className="w-4 h-4 inline mr-1" /> {t('coRoutte.join')}
                </button>
              </div>
              {activeCode && activeCode !== coRoutteCode && (
                <button onClick={() => setActiveCode(coRoutteCode)} className="mt-2 text-[10px] text-muted-foreground hover:text-foreground">
                  {t('coRoutte.backToRoom')}
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CoRoutteSheet;
