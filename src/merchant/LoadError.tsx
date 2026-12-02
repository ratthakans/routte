import { useTranslation } from 'react-i18next';
import { CloudOff } from 'lucide-react';

/** "Couldn't load — Retry". Never leave a screen spinning or showing an empty
 *  list that looks like "nothing here" when the truth is "no answer". */
const LoadError = ({ message, onRetry, compact = false }: { message?: string; onRetry: () => void; compact?: boolean }) => {
  const { t } = useTranslation();
  return (
    <div role="alert" className={compact
      ? 'rounded-2xl border border-dashed border-border p-4 flex items-center gap-3'
      : 'flex flex-col items-center justify-center text-center px-6 py-16'}>
      <CloudOff className={compact ? 'w-5 h-5 text-muted-foreground shrink-0' : 'w-10 h-10 text-muted-foreground'} />
      <p className={`text-sm text-muted-foreground ${compact ? 'flex-1' : 'mt-3 max-w-xs'}`}>{message || t('merchant.common.loadFailed')}</p>
      <button onClick={onRetry}
        className={`${compact ? '' : 'mt-5'} px-5 min-h-11 rounded-xl bg-gradient-accent text-accent-foreground font-bold text-sm shrink-0`}>
        {t('merchant.common.retry')}
      </button>
    </div>
  );
};

export default LoadError;
