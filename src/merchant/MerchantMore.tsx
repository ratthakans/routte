import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, Users, LogOut, ChevronRight, Loader2, Store, Headset } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getMyVenues, createPoiCheckout, type Venue } from '@/lib/merchant';
import { getMyAdminCommunities } from '@/lib/communityAdmin';
import BoostPoiSheet, { type BoostTier } from '@/components/BoostPoiSheet';
import SupportChat from '@/components/SupportChat';
import MerchantNav from './MerchantNav';

const MerchantMore = () => {
  const navigate = useNavigate();
  const [venue, setVenue] = useState<Venue | null>(null);
  const [email, setEmail] = useState('');
  const [isCommAdmin, setIsCommAdmin] = useState(false);
  const [boostOpen, setBoostOpen] = useState(false);
  const [boosting, setBoosting] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { navigate('/login', { replace: true }); return; }
      setEmail(user.email ?? '');
      const vs = await getMyVenues(user.id);
      if (!vs.length) { navigate('/register', { replace: true }); return; }
      setVenue(vs[0] ?? null);
      getMyAdminCommunities(user.id).then((c) => setIsCommAdmin(c.length > 0)).catch(() => {});
    })();
  }, [navigate]);

  const promote = async (tier: BoostTier) => {
    if (tier === 'free' || !venue) { setBoostOpen(false); return; }
    setBoosting(true);
    const res = await createPoiCheckout(venue.id, tier === 'featured' ? 'premium' : 'pro');
    setBoosting(false);
    if (res.url) { window.location.href = res.url; return; }
    if (!res.configured) { toast('Payments are being set up — you’re on the list.'); setBoostOpen(false); return; }
    toast.error(res.error || 'Could not start checkout.');
  };

  const logout = async () => { await supabase.auth.signOut(); navigate('/login', { replace: true }); };

  const Row = ({ icon, title, sub, onClick }: { icon: React.ReactNode; title: string; sub: string; onClick: () => void }) => (
    <button onClick={onClick} className="w-full rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 hover:border-accent/40 transition-colors text-left">
      <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-display font-bold text-foreground">{title}</p>
        <p className="text-[11px] text-muted-foreground mt-0.5">{sub}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
    </button>
  );

  return (
    <div className="min-h-screen bg-background safe-area-top pb-24">
      <div className="w-full max-w-[480px] mx-auto px-5">
        <header className="pt-5 mb-5">
          <span className="font-logo text-lg tracking-[0.2em] text-foreground">ROUTTE</span>
          <p className="text-[10px] font-mono-data uppercase tracking-[0.22em] text-accent mt-0.5">More</p>
        </header>

        {venue && (
          <div className="rounded-2xl border border-border surface-2 p-4 flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-gradient-accent text-accent-foreground flex items-center justify-center shrink-0"><Store className="w-5 h-5" /></div>
            <div className="min-w-0"><p className="text-sm font-display font-bold text-foreground truncate">{venue.name}</p>{venue.city && <p className="text-[11px] text-muted-foreground">{venue.city}</p>}</div>
          </div>
        )}

        <div className="space-y-2.5">
          <Row icon={<TrendingUp className="w-5 h-5" />} title="Get discovered" sub="Promote your venue in Explore & every route" onClick={() => setBoostOpen(true)} />
          {isCommAdmin && (
            <Row icon={<Users className="w-5 h-5" />} title="Manage community" sub="Create events & see your members" onClick={() => navigate('/community')} />
          )}
          <Row icon={<Headset className="w-5 h-5" />} title="Contact support" sub="Questions about your venue, perks or payouts" onClick={() => setSupportOpen(true)} />
        </div>

        <div className="mt-8 pt-5 border-t border-border/60">
          <p className="text-[11px] text-muted-foreground mb-3">{email}</p>
          <button onClick={logout} className="w-full p-3 rounded-xl border border-destructive/40 text-destructive flex items-center justify-center gap-2 text-sm font-medium hover:bg-destructive/10 transition-colors">
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </div>

      <BoostPoiSheet open={boostOpen} onClose={() => setBoostOpen(false)} onChoose={promote} />
      <SupportChat open={supportOpen} onClose={() => setSupportOpen(false)} app="merchant" />
      {boosting && <div className="fixed inset-0 z-[70] bg-foreground/40 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-accent-foreground" /></div>}
      <MerchantNav />
    </div>
  );
};

export default MerchantMore;
