import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { ArrowLeft, Loader2, Check, KeyRound, Users, Building2, BadgeCheck } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { track , reportError } from '@/lib/analytics';
import { haptic } from '@/lib/haptic';
import { getCommunities, joinCommunity, leaveCommunity, REASON, type Community } from '@/lib/community';
import EventsPanel from '@/components/EventsPanel';

/**
 * Two tabs, one screen. Communities and Events were separate routes asking the
 * same question — what other people on Routte are up to — and neither carried
 * enough alone to be worth its own place in the app.
 */
const Communities = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'events' ? 'events' : 'communities';
  const setTab = (next: 'communities' | 'events') => {
    // replace, so the tabs don't stack up in the back stack.
    setParams(next === 'events' ? { tab: 'events' } : {}, { replace: true });
  };
  const [items, setItems] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [codeFor, setCodeFor] = useState<string | null>(null);
  const [code, setCode] = useState('');

  const load = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { navigate('/auth'); return; }
    try { setItems(await getCommunities(user.id)); } catch (e) { reportError('communities_load', e); }
    setLoading(false);
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, []);

  const join = async (c: Community, withCode?: string) => {
    setBusy(c.id);
    const res = await joinCommunity(c.id, withCode);
    setBusy(null);
    if (!res.ok) { toast.error(REASON[res.reason || ''] || res.reason || 'Could not join.'); return; }
    haptic('medium');
    track('community_joined', { slug: c.slug });
    toast.success(t('communities.joinedToast', { name: res.name }));
    setCodeFor(null); setCode('');
    load();
  };

  const leave = async (c: Community) => {
    setBusy(c.id);
    const res = await leaveCommunity(c.id);
    setBusy(null);
    if (!res.ok) { toast.error(res.reason || 'Failed'); return; }
    toast(t('communities.leftToast', { name: c.name }));
    load();
  };

  const onJoinClick = (c: Community) => {
    if (c.joined) return leave(c);
    if (c.join_policy === 'code') { setCodeFor(c.id); return; }
    join(c); // open + domain (domain is verified server-side by email)
  };

  const card = (c: Community) => (
    <motion.div key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className={`rounded-2xl border p-4 ${c.joined ? 'border-accent/40 bg-gradient-to-br from-accent/10 to-transparent' : 'border-border bg-card'}`}>
      <div className="flex items-start gap-3">
        <div className="text-3xl leading-none">{c.icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-display font-bold text-foreground">{c.name}</h3>
            {c.join_policy === 'code' && <KeyRound className="w-3 h-3 text-muted-foreground" />}
            {c.join_policy === 'domain' && <BadgeCheck className="w-3.5 h-3.5 text-accent" />}
          </div>
          {c.description && <p className="text-[12px] text-muted-foreground mt-0.5">{c.description}</p>}
          {c.join_policy === 'domain' && c.email_domain && !c.joined && (
            <p className="text-[11px] text-accent mt-1">Requires your <span className="font-mono-data">@{c.email_domain}</span> email</p>
          )}
        </div>
        <button
          onClick={() => onJoinClick(c)}
          disabled={busy === c.id}
          className={`shrink-0 px-4 h-9 rounded-full text-[12px] font-bold flex items-center gap-1.5 transition-colors ${
            c.joined ? 'border border-border text-muted-foreground' : 'bg-gradient-accent text-accent-foreground'
          } disabled:opacity-60`}
        >
          {busy === c.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
            : c.joined ? <><Check className="w-3.5 h-3.5" /> {t('communities.joined')}</>
            : c.join_policy === 'domain' ? 'Verify' : t('communities.join')}
        </button>
      </div>

      {codeFor === c.id && !c.joined && (
        <div className="flex gap-2 mt-3 pt-3 border-t border-border/50">
          <input
            value={code} onChange={(e) => setCode(e.target.value)} placeholder="Enter member code" autoFocus
            className="flex-1 h-10 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40"
          />
          <button onClick={() => join(c, code)} disabled={busy === c.id || !code}
            className="px-4 h-10 rounded-lg bg-gradient-accent text-accent-foreground text-[12px] font-bold disabled:opacity-50">
            Submit
          </button>
        </div>
      )}
    </motion.div>
  );

  const communities = items.filter((c) => c.type !== 'corporate');
  const workplaces = items.filter((c) => c.type === 'corporate');

  return (
    <div className="min-h-screen bg-background pb-28 md:pb-24">
      <div className="w-full max-w-2xl mx-auto md:px-8">
        <header className="flex items-center gap-3 px-5 pt-4">
          <button onClick={() => navigate(-1)} className="w-9 h-9 -ml-1 flex items-center justify-center text-muted-foreground hover:text-foreground" aria-label="Back">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <span className="text-lg font-logo text-foreground">ROUTTE</span>
            <p className="text-[10px] text-muted-foreground tracking-wider flex items-center gap-1.5 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
              <span className="text-accent font-medium">{t('communities.tabs.people')}</span>
            </p>
          </div>
        </header>

        {/* Tabs */}
        <div className="px-5 pt-4">
          <div className="flex gap-1 p-1 rounded-full surface-2 border border-border">
            {(['communities', 'events'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                aria-current={tab === k}
                className={`flex-1 h-9 rounded-full text-[12px] font-bold transition-colors ${
                  tab === k ? 'bg-gradient-accent text-accent-foreground' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t(`communities.tabs.${k}`)}
              </button>
            ))}
          </div>
        </div>

        {tab === 'events' ? (
          <div className="px-5 pt-4">
            <EventsPanel onNeedBadge={() => setTab('communities')} />
          </div>
        ) : (
        <div className="px-5 pt-4">
          <p className="text-sm text-muted-foreground mb-4">
            {t('communities.subtitle')}
          </p>

          {loading ? (
            <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-2xl bg-secondary/40 animate-pulse" />)}</div>
          ) : items.length === 0 ? (
            <div className="text-center py-14 rounded-2xl border border-dashed border-border">
              <Users className="w-8 h-8 mx-auto mb-2 text-muted-foreground opacity-50" />
              <p className="text-sm text-muted-foreground">{t('communities.empty')}</p>
            </div>
          ) : (
            <div className="space-y-6">
              {communities.length > 0 && <div className="space-y-3">{communities.map(card)}</div>}
              {workplaces.length > 0 && (
                <div>
                  <h2 className="text-[10px] font-mono-data font-bold uppercase tracking-[0.24em] text-muted-foreground mb-2 flex items-center gap-1.5">
                    <Building2 className="w-3 h-3" /> Workplace · verified by work email
                  </h2>
                  <div className="space-y-3">{workplaces.map(card)}</div>
                </div>
              )}
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
};

export default Communities;
