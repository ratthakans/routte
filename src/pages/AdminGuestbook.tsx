import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { passApi, type GuestNote } from '@/admin/passApi';
import { MockBanner, selectCls, ShowingMore, InlineError } from '@/admin/PassBits';
import { ReasonDialog } from '@/admin/ReasonDialog';
import { LoadingState, ErrorState, EmptyState, PAGE_SIZE } from '@/admin/ui';
import { useConfirm } from '@/admin/useConfirm';

const AdminGuestbook = () => {
  const confirm = useConfirm();
  const [status, setStatus] = useState<'visible' | 'hidden' | 'all'>('visible');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [rows, setRows] = useState<GuestNote[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [hiding, setHiding] = useState<GuestNote | null>(null);

  const load = useCallback(async () => {
    try { const r = await passApi.listNotes(status, limit); setRows(r.rows); setTotal(r.total); setError(null); }
    catch (e) { setError((e as Error).message); }
  }, [status, limit]);
  useEffect(() => { load(); }, [load]);

  const show = async (n: GuestNote) => {
    setActionError(null);
    if (!(await confirm({ title: 'Show this note again?', details: [{ label: 'Venue', value: n.venue }, { label: 'Note', value: n.body }], confirmLabel: 'Show note' }))) return;
    try { await passApi.setNoteStatus(n.id, 'visible'); toast.success('Note is visible again'); load(); }
    catch (e) { setActionError((e as Error).message); }
  };

  return (
    <div className="space-y-4">
      <MockBanner />
      <select className={`${selectCls} !w-44`} value={status} onChange={(e) => { setStatus(e.target.value as typeof status); setLimit(PAGE_SIZE); setRows(null); }} aria-label="Show notes">
        <option value="visible">Visible</option><option value="hidden">Hidden</option><option value="all">All</option>
      </select>
      <InlineError message={actionError} />
      {error && <ErrorState message={error} onRetry={load} />}
      {!rows && !error && <LoadingState />}
      {rows?.length === 0 && <EmptyState title={status === 'hidden' ? 'Nothing is hidden.' : 'No guestbook notes yet.'} />}
      <ul className="space-y-2">
        {rows?.map((n) => (
          <li key={n.id} className={`rounded-xl border hairline surface-1 p-3 flex flex-wrap items-start justify-between gap-3 ${n.status === 'hidden' ? 'opacity-70' : ''}`}>
            <div className="min-w-0 flex-1">
              <p className="text-sm break-words">“{n.body}”</p>
              <p className="text-xs text-muted-foreground mt-1">{n.venue} · {new Date(n.created_at).toLocaleString()} · order {n.order_id.slice(0, 8)}{n.status === 'hidden' ? ' · hidden' : ''}</p>
            </div>
            {n.status === 'visible'
              ? <Button size="sm" variant="outline" className="text-destructive" onClick={() => { setActionError(null); setHiding(n); }}>Hide…</Button>
              : <Button size="sm" variant="outline" onClick={() => show(n)}>Show again</Button>}
          </li>
        ))}
      </ul>
      {rows && rows.length > 0 && <ShowingMore shown={rows.length} total={total} onMore={() => setLimit((l) => l + PAGE_SIZE)} />}
      {hiding && (
        <ReasonDialog title="Hide this note?" description="Other guests stop seeing it. You can show it again later." details={[['Venue', hiding.venue], ['Note', hiding.body]]}
          confirmLabel="Hide note" destructive onClose={() => setHiding(null)}
          onConfirm={async (reason) => { await passApi.setNoteStatus(hiding.id, 'hidden', reason); toast.success('Note hidden'); setHiding(null); load(); }} />
      )}
    </div>
  );
};

export default AdminGuestbook;
