import { useCallback, useEffect, useState } from 'react';
import { Camera, CheckCircle2, AlertTriangle, XCircle, Loader2, X, Search } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useQrScanner } from '@/merchant/useQrScanner';
import { Button } from '@/components/ui/button';

// The door on launch night: scan a guest's ticket QR (or look them up by
// name / ticket number), and the screen says exactly what to do. Built for a
// phone held at the entrance — big type, one decision per screen, then back to
// scanning. Everything goes through launch_check_in(); the list refreshes after.

type Result =
  | { result: 'ok' | 'already'; ticket_no: number; name: string; role?: string; company?: string | null; was?: string; checked_in_at?: string }
  | { result: 'not_confirmed'; status: string; ticket_no: number; name: string; role?: string; company?: string | null }
  | { result: 'not_found' };

type Guest = { ticket_no: number; full_name: string; checkin_code: string; status: string };

const codeFrom = (text: string): string | null => {
  const t = text.trim();
  try {
    const u = new URL(t);
    const c = u.searchParams.get('t');
    if (c) return c.toLowerCase();
  } catch { /* not a URL */ }
  return /^[0-9a-f]{16}$/i.test(t) ? t.toLowerCase() : null;
};

const pad = (n: number) => String(n).padStart(4, '0');

const LaunchDoor = ({ guests, onClose, onChanged }: { guests: Guest[]; onClose: () => void; onChanged: () => void }) => {
  const [res, setRes] = useState<Result | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');

  const check = useCallback(async (c: string, force = false) => {
    setBusy(true);
    setCode(c);
    const { data, error } = await (supabase.rpc as any)('launch_check_in', { p_code: c, p_force: force });
    setBusy(false);
    setRes(error ? { result: 'not_found' } : (data as Result));
    if (!error && (data?.result === 'ok')) onChanged();
  }, [onChanged]);

  const onScan = useCallback((text: string) => {
    const c = codeFrom(text);
    if (!c) { setRes({ result: 'not_found' }); return; }
    void check(c);
  }, [check]);

  const { videoRef, canvasRef, start, stop, state, error } = useQrScanner(onScan);
  useEffect(() => { void start(); return () => stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const next = () => { setRes(null); setCode(null); setQ(''); void start(); };

  const matches = q.trim().length >= 2
    ? guests.filter((g) => g.full_name.toLowerCase().includes(q.trim().toLowerCase()) || pad(g.ticket_no).includes(q.trim())).slice(0, 6)
    : [];

  const tone = !res ? '' : res.result === 'ok' ? 'bg-emerald-600' : res.result === 'already' ? 'bg-amber-500' : 'bg-destructive';

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      <div className="flex items-center justify-between px-4 h-14 border-b hairline shrink-0">
        <p className="font-display font-bold">Door · check-in</p>
        <button onClick={() => { stop(); onClose(); }} aria-label="Close" className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-secondary"><X className="w-5 h-5" /></button>
      </div>

      {res ? (
        <div className={`flex-1 flex flex-col items-center justify-center text-white p-8 text-center ${tone}`}>
          {res.result === 'ok' && <CheckCircle2 className="w-20 h-20" />}
          {res.result === 'already' && <AlertTriangle className="w-20 h-20" />}
          {(res.result === 'not_confirmed' || res.result === 'not_found') && <XCircle className="w-20 h-20" />}
          {'name' in res && <p className="mt-6 text-4xl font-display font-bold leading-tight">{res.name}</p>}
          {'ticket_no' in res && <p className="mt-2 font-mono-data text-lg opacity-90">Nº {pad(res.ticket_no)}{res.company ? ` · ${res.company}` : ''}</p>}
          <p className="mt-6 text-2xl font-bold">
            {res.result === 'ok' && 'Welcome in'}
            {res.result === 'already' && `Already checked in${res.checked_in_at ? ` at ${new Date(res.checked_in_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
            {res.result === 'not_confirmed' && `Not confirmed (${res.status})`}
            {res.result === 'not_found' && 'No ticket for this code'}
          </p>
          <div className="mt-10 flex flex-col gap-3 w-full max-w-xs">
            {res.result === 'not_confirmed' && code && (
              <Button size="lg" variant="secondary" disabled={busy} onClick={() => check(code, true)}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Let in anyway'}
              </Button>
            )}
            <Button size="lg" variant="secondary" onClick={next} className="gap-2"><Camera className="w-4 h-4" /> Next guest</Button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col">
          <div className="relative flex-1 bg-black">
            <video ref={videoRef} className="absolute inset-0 w-full h-full object-cover" muted playsInline />
            <canvas ref={canvasRef} className="hidden" />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-60 h-60 rounded-3xl border-4 border-white/80" />
            </div>
            {(state === 'starting' || busy) && <Loader2 className="absolute top-4 right-4 w-5 h-5 animate-spin text-white" />}
            {error && <p className="absolute bottom-4 inset-x-4 text-center text-sm text-white bg-black/60 rounded-xl p-3">{error}</p>}
          </div>
          <div className="p-4 border-t hairline space-y-2 shrink-0">
            <label className="flex items-center gap-2 h-11 px-3 rounded-xl border border-border bg-background">
              <Search className="w-4 h-4 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="No QR? Name or ticket number"
                className="flex-1 bg-transparent text-sm focus:outline-none" />
            </label>
            {matches.map((g) => (
              <button key={g.checkin_code} onClick={() => { stop(); void check(g.checkin_code); }}
                className="w-full flex items-center justify-between rounded-xl border border-border px-3 py-2.5 text-left hover:border-accent/40">
                <span className="text-sm"><span className="font-mono-data text-muted-foreground mr-2">{pad(g.ticket_no)}</span>{g.full_name}</span>
                <span className="text-[11px] uppercase text-muted-foreground">{g.status.replace('_', ' ')}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default LaunchDoor;
