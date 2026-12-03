import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { InlineError } from '@/admin/PassBits';

/** An action that needs a written reason (kept in the audit history): void a redemption, redeem by hand. */
export const ReasonDialog = ({ title, description, details, confirmLabel, destructive, onConfirm, onClose }: {
  title: string; description: string; details: [string, string][]; confirmLabel: string; destructive?: boolean;
  onConfirm: (reason: string) => Promise<void>; onClose: () => void;
}) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setBusy(true); setError(null);
    try { await onConfirm(reason.trim()); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>
        <dl className="rounded-lg border hairline divide-y hairline text-sm">
          {details.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 px-3 py-2"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium text-right break-words">{v}</dd></div>
          ))}
        </dl>
        <label className="block space-y-1"><span className="text-xs text-muted-foreground">Reason (required, kept in the history)</span>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} className="text-base" autoFocus /></label>
        <InlineError message={error} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button className={destructive ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : undefined}
            disabled={busy || reason.trim().length < 3} onClick={go}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
