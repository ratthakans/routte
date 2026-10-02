import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, AlertTriangle, XCircle, Loader2, X, Search, RotateCw, WifiOff } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useQrScanner } from '@/hooks/useQrScanner';
import { Button } from '@/components/ui/button';

// The door on launch night: scan a guest's ticket QR (or look them up by
// name / ticket number), and the screen says exactly what to do. Built for a
// phone held at the entrance — big type, one decision per screen, then back to
// scanning. Everything goes through launch_check_in(); the list refreshes after.

type Result =
  | { result: 'ok' | 'already'; ticket_no: number; name: string; role?: string; company?: string | null; was?: string; checked_in_at?: string }
  | { result: 'not_confirmed'; status: string; ticket_no: number; name: string; role?: string; company?: string | null }
  | { result: 'not_found' }
  // The check itself failed (network, expired session → 'not_admin'). Not the
  // same as "no ticket": the guest may well be on the list.
  | { result: 'error'; message: string };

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

// Name or ticket number. "#12", "Nº 12", "0012" and "12" all mean ticket 12,
// and that exact ticket comes first — at the door the number is what's on the
// guest's screen, and #0120 / #1200 listed above #0012 sends staff to the
// wrong person.
const searchGuests = (guests: Guest[], raw: string, limit = 6): Guest[] => {
  const q = raw.trim().toLowerCase();
  const digits = q.replace(/^(#|nº|no\.?)\s*/, '');
  const num = /^\d+$/.test(digits) ? parseInt(digits, 10) : null;
  // One digit is a real ticket number; one letter would match half the list.
  if (num === null && q.length < 2) return [];
  const rank = (g: Guest): number => {
    if (num !== null && g.ticket_no === num) return 0;
    if (num !== null && pad(g.ticket_no).includes(digits)) return 1;
    const name = g.full_name.toLowerCase();
    if (q.length >= 2 && name.startsWith(q)) return 2;
    if (q.length >= 2 && name.includes(q)) return 3;
    return -1;
  };
  return guests
    .map((g) => ({ g, r: rank(g) }))
    .filter((x) => x.r >= 0)
    .sort((a, b) => a.r - b.r || a.g.ticket_no - b.g.ticket_no)
    .slice(0, limit)
    .map((x) => x.g);
};

const LaunchDoor = ({ guests, onClose, onChanged }: { guests: Guest[]; onClose: () => void; onChanged: () => void }) => {
  const [res, setRes] = useState<Result | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  // Refs, not state, for the guards: a double tap lands both clicks before
  // React re-renders, so a state flag would let the second check through and
  // show amber "already checked in" for the guest just admitted.
  const busyRef = useRef(false);
  const showingRef = useRef(false);
  showingRef.current = !!res;
  const lastForceRef = useRef(false);

  const check = useCallback(async (c: string, force = false) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setCode(c);
    lastForceRef.current = force;
    try {
      const { data, error } = await (supabase.rpc as any)('launch_check_in', { p_code: c, p_force: force });
      if (error || !data?.result) {
        setRes({ result: 'error', message: error?.message || 'No answer from the server' });
      } else {
        setRes(data as Result);
        if (data.result === 'ok') onChanged();
      }
    } catch (e) {
      setRes({ result: 'error', message: String(e) });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [onChanged]);

  const onScan = useCallback((text: string) => {
    // One guest at a time: a scan while a check is running or a verdict is on
    // screen is someone else's phone drifting into frame.
    if (busyRef.current || showingRef.current) return;
    const c = codeFrom(text);
    if (!c) { setRes({ result: 'not_found' }); return; }
    void check(c);
  }, [check]);

  const { videoRef, canvasRef, start, stop, state, error } = useQrScanner(onScan);
  useEffect(() => { void start(); return () => stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const next = () => { setRes(null); setCode(null); setQ(''); void start(); };
  // Same code, same force flag — a retry must not quietly become "let in anyway".
  const retry = () => { if (code) void check(code, lastForceRef.current); };

  const matches = searchGuests(guests, q);

  const tone = !res ? '' : res.result === 'ok' ? 'bg-emerald-600' : res.result === 'already' ? 'bg-amber-500'
    : res.result === 'error' ? 'bg-slate-700' : 'bg-destructive';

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
          {res.result === 'error' && <WifiOff className="w-20 h-20" />}
          {'name' in res && <p className="mt-6 text-4xl font-display font-bold leading-tight">{res.name}</p>}
          {'ticket_no' in res && <p className="mt-2 font-mono-data text-lg opacity-90">Nº {pad(res.ticket_no)}{res.company ? ` · ${res.company}` : ''}</p>}
          <p className="mt-6 text-2xl font-bold">
            {res.result === 'ok' && 'Welcome in'}
            {res.result === 'already' && `Already checked in${res.checked_in_at ? ` at ${new Date(res.checked_in_at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
            {res.result === 'not_confirmed' && `Not confirmed (${res.status})`}
            {res.result === 'not_found' && 'No ticket for this code'}
            {res.result === 'error' && "Couldn't check — retry"}
          </p>
          {res.result === 'error' && <p className="mt-2 text-sm opacity-80 max-w-xs break-words">{res.message}</p>}
          <div className="mt-10 flex flex-col gap-3 w-full max-w-xs">
            {res.result === 'not_confirmed' && code && (
              <Button size="lg" variant="secondary" disabled={busy} onClick={() => check(code, true)}>
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Let in anyway'}
              </Button>
            )}
            {res.result === 'error' && code && (
              <Button size="lg" variant="secondary" disabled={busy} onClick={retry} className="gap-2">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <><RotateCw className="w-4 h-4" /> Retry</>}
              </Button>
            )}
            <Button size="lg" variant="secondary" disabled={busy} onClick={next} className="gap-2"><Camera className="w-4 h-4" /> Next guest</Button>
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
              <button key={g.checkin_code} disabled={busy} onClick={() => { if (busyRef.current) return; stop(); void check(g.checkin_code); }}
                className="w-full flex items-center justify-between rounded-xl border border-border px-3 py-2.5 text-left hover:border-accent/40 disabled:opacity-50">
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
