import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
// CloudOff, not WifiOff, and the same glyph the dashboard uses for its offline
// state: the phone can hold a perfectly good wifi bar and still not reach us.
import { X, Loader2, CloudOff } from 'lucide-react';
import { toast } from 'sonner';
import { recordManual, reasonText, type DealRow, type Venue } from '@/lib/merchant';

interface Props {
  venue: Venue;
  deals: DealRow[];
  onClose: () => void;
  onRecorded: () => void;
}

/** Fallback for when scanning isn't possible (no camera / offline). Staff
 *  honor the perk and record it; queued locally if the network is down. */
const ManualEntry = ({ venue, deals, onClose, onRecorded }: Props) => {
  const { t } = useTranslation();
  const [dealId, setDealId] = useState(deals[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!dealId) { toast.error(t('merchant.manualEntry.pickPerk')); return; }
    setSaving(true);
    const amt = amount ? parseFloat(amount) : null;
    const res = await recordManual(venue.id, dealId, Number.isFinite(amt as number) && (amt as number) > 0 ? amt : null);
    setSaving(false);
    // Server said no (limit reached, unpublished deal, …) — don't pretend it saved.
    if (res.rejected) {
      toast.error(reasonText(t, res.reason) || t('merchant.scan.somethingWrong'));
      return;
    }
    toast.success(res.queued ? t('merchant.manualEntry.savedOffline') : t('merchant.manualEntry.recorded'));
    onRecorded();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[65] bg-foreground/40 backdrop-blur-sm flex items-end md:items-center justify-center" onClick={onClose}>
      <motion.div
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
        transition={{ type: 'tween', duration: 0.22 }}
        className="w-full max-w-lg bg-card rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-display font-bold text-foreground">{t('merchant.common.recordWithoutScanning')}</h3>
          <button onClick={onClose} className="w-11 h-11 -mr-2 flex items-center justify-center text-muted-foreground"><X className="w-5 h-5" /></button>
        </div>

        {!navigator.onLine && (
          <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
            <CloudOff className="w-3.5 h-3.5" /> {t('merchant.manualEntry.offlineSync')}
          </div>
        )}

        {deals.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('merchant.manualEntry.noPublishedPerks')}</p>
        ) : (
          <>
            <div className="space-y-1.5">
              <label className="text-xs font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('merchant.manualEntry.perk')}</label>
              <select value={dealId} onChange={(e) => setDealId(e.target.value)}
                className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground appearance-none">
                {deals.map((d) => <option key={d.id} value={d.id}>{d.title || t('merchant.common.memberPerk')} — {d.value_desc}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-mono-data uppercase tracking-[0.18em] text-muted-foreground">{t('merchant.manualEntry.billOptional')}</label>
              <input type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t('merchant.common.billPlaceholder')}
                className="w-full h-12 rounded-xl border border-border bg-background px-3 text-base text-foreground focus:outline-none focus:ring-2 focus:ring-accent/40" />
            </div>
            <button onClick={submit} disabled={saving}
              className="w-full h-12 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : t('merchant.manualEntry.recordPerk')}
            </button>
          </>
        )}
      </motion.div>
    </div>
  );
};

export default ManualEntry;
