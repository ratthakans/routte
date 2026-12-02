import { useCallback, useRef, useState, type ReactNode } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { ConfirmContext, type ConfirmOptions } from '@/admin/useConfirm';

/** Replaces window.confirm / prompt: names the amount, payee and effect, with optional type-to-confirm. */
export const ConfirmProvider = ({ children }: { children: ReactNode }) => {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const [typed, setTyped] = useState('');
  const resolver = useRef<((v: boolean) => void) | null>(null);

  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setTyped('');
    setOpts(o);
  }), []);

  const close = (v: boolean) => {
    resolver.current?.(v);
    resolver.current = null;
    setOpts(null);
  };

  const ready = !opts?.typeToConfirm || typed.trim() === opts.typeToConfirm;

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <AlertDialog open={!!opts} onOpenChange={(o) => { if (!o) close(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{opts?.title}</AlertDialogTitle>
            {opts?.description && <AlertDialogDescription className="whitespace-pre-line">{opts.description}</AlertDialogDescription>}
          </AlertDialogHeader>
          {opts?.details && opts.details.length > 0 && (
            <dl className="rounded-lg border hairline divide-y hairline text-sm">
              {opts.details.map((d) => (
                <div key={d.label} className="flex justify-between gap-4 px-3 py-2">
                  <dt className="text-muted-foreground">{d.label}</dt>
                  <dd className="font-medium text-right break-words">{d.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {opts?.typeToConfirm && (
            <div className="space-y-1.5">
              <label className="text-xs text-muted-foreground">Type <b>{opts.typeToConfirm}</b> to confirm</label>
              <Input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} aria-label={`Type ${opts.typeToConfirm} to confirm`} />
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => close(false)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={!ready}
              onClick={(e) => { if (!ready) { e.preventDefault(); return; } close(true); }}
              className={opts?.destructive ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : undefined}
            >
              {opts?.confirmLabel || 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConfirmContext.Provider>
  );
};
