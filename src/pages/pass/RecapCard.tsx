// The Route Recap Card: draws the 1080×1920 PNG, previews it, and offers share / save.
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Loader2, Share2, X } from 'lucide-react';
import { renderRecap } from '@/lib/passRecap';
import type { PassRoute } from '@/lib/pass';
import { trackPass as track } from '@/lib/pass';
import { useLang } from './useLang';

const RecapCard = ({ route, onClose }: { route: PassRoute; onClose: () => void }) => {
  const { t } = useTranslation();
  const lang = useLang();
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);

  const labels = useMemo(() => ({
    vibe: t(`pass.vibe.${route.vibe}.name`),
    tagline: t(`pass.vibe.${route.vibe}.tagline`),
    stamp: t('pass.recap.stamp'),
    open: '',
    dateLine: t('pass.recap.dateLine', {
      date: new Date().toLocaleDateString(lang === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      place: `${route.area}, ${route.city}`,
    }),
    site: t('pass.recap.site'),
  }), [t, route, lang]);

  useEffect(() => {
    let off = false; let made: string | null = null;
    setBlob(null); setUrl(null); setFailed(false);
    renderRecap(route, labels).then((b) => {
      if (off) return;
      made = URL.createObjectURL(b); setBlob(b); setUrl(made);
    }).catch(() => { if (!off) setFailed(true); });
    return () => { off = true; if (made) URL.revokeObjectURL(made); };
  }, [route, labels]);

  const file = blob ? new File([blob], 'routte-recap.png', { type: 'image/png' }) : null;
  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

  const save = () => {
    if (!url) return;
    const a = document.createElement('a'); a.href = url; a.download = 'routte-recap.png';
    document.body.appendChild(a); a.click(); a.remove();
    setSaved(true); track('pass_recap_saved');
  };
  const share = async () => {
    if (!file) return;
    try { await navigator.share({ files: [file], title: t('pass.recap.shareTitle', { area: route.area }) }); track('pass_recap_shared'); }
    catch { /* cancelled */ }
  };

  return (
    <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-xl overflow-y-auto" role="dialog" aria-modal="true" aria-label={t('pass.recap.title')}>
      <div className="max-w-md mx-auto px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-2xl font-display font-bold">{t('pass.recap.title')}</h2>
            <p className="text-sm text-muted-foreground">{t('pass.recap.sub')}</p>
          </div>
          <button onClick={onClose} aria-label={t('pass.common.close')} className="w-10 h-10 rounded-full border border-border surface-2 flex items-center justify-center"><X className="w-4 h-4" /></button>
        </div>
        <div className="mt-5 mx-auto rounded-3xl overflow-hidden border border-border bg-card" style={{ aspectRatio: '1080 / 1920', maxHeight: '62dvh' }}>
          {url ? <img src={url} alt={t('pass.recap.title')} className="w-full h-full object-contain" /> : (
            <div className="w-full h-full flex items-center justify-center text-sm text-muted-foreground">
              {failed ? t('pass.recap.failed') : <Loader2 className="w-6 h-6 animate-spin text-accent" />}
            </div>
          )}
        </div>
        <div className="mt-5 grid gap-3">
          {canShare && (
            <button onClick={share} className="h-14 rounded-2xl bg-gradient-accent text-accent-foreground font-bold flex items-center justify-center gap-2"><Share2 className="w-4 h-4" /> {t('pass.recap.share')}</button>
          )}
          <button onClick={save} disabled={!url}
            className={`h-14 rounded-2xl font-bold flex items-center justify-center gap-2 disabled:opacity-50 ${canShare ? 'border border-border surface-2' : 'bg-gradient-accent text-accent-foreground'}`}>
            <Download className="w-4 h-4" /> {saved ? t('pass.recap.saved') : t('pass.recap.save')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default RecapCard;
