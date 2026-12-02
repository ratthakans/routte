import { useContext, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Inbox, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ActionsSlotContext } from '@/admin/shellContext';

/** Right-hand side of the page header (filters, range pickers, primary button). */
export const PageActions = ({ children }: { children: ReactNode }) => {
  const slot = useContext(ActionsSlotContext);
  return slot ? createPortal(children, slot) : null;
};

export const LoadingState = ({ label = 'Loading…' }: { label?: string }) => (
  <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
    <Loader2 className="w-4 h-4 animate-spin" /> {label}
  </div>
);

export const EmptyState = ({ title, hint, icon }: { title: string; hint?: string; icon?: ReactNode }) => (
  <div className="flex flex-col items-center text-center gap-1 py-16 text-muted-foreground">
    <div className="opacity-50 mb-1">{icon || <Inbox className="w-9 h-9" />}</div>
    <p className="text-sm text-foreground/80">{title}</p>
    {hint && <p className="text-xs max-w-sm">{hint}</p>}
  </div>
);

export const ErrorState = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div role="alert" className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 flex items-start gap-3">
    <AlertCircle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
    <div className="flex-1 min-w-0">
      <p className="text-sm text-destructive break-words">Couldn't load: {message}</p>
    </div>
    {onRetry && <Button size="sm" variant="outline" onClick={onRetry}>Retry</Button>}
  </div>
);

/** "Showing N of M" with a way to load the next page. */
export const ShowingMore = ({ shown, total, onMore, loading }: { shown: number; total: number | null; onMore: () => void; loading?: boolean }) => {
  if (total === null || shown === 0) return null;
  return (
    <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground pt-2">
      <span>Showing {shown} of {total}</span>
      {total > shown && (
        <Button variant="outline" size="sm" onClick={onMore} disabled={loading}>
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Load more'}
        </Button>
      )}
    </div>
  );
};

export const PAGE_SIZE = 50;
