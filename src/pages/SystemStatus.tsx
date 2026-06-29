import { ArrowLeft, CheckCircle2, XCircle, RefreshCw, AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useMapsStatus } from '@/hooks/useMapsStatus';

export default function SystemStatus() {
  const { status, loading, refresh } = useMapsStatus(true);

  const badge = (() => {
    if (!status) return <Badge variant="secondary">Checking…</Badge>;
    if (status.overall === 'healthy') return <Badge className="bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/15">Healthy</Badge>;
    if (status.overall === 'blocked') return <Badge variant="destructive">Blocked (403)</Badge>;
    if (status.overall === 'missing_credentials') return <Badge variant="destructive">Not Connected</Badge>;
    return <Badge variant="secondary">Degraded</Badge>;
  })();

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <Link to="/profile" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <Button variant="ghost" size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </Button>
      </div>

      <h1 className="text-2xl font-semibold">System Status</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Live health of integrations powering routes, photos, and location.
      </p>

      <div className="mt-6 rounded-2xl border border-border/60 bg-card p-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Google Maps Platform</div>
            <div className="mt-1 text-lg font-medium">Overall</div>
          </div>
          {badge}
        </div>
        {status?.message && (
          <p className="mt-3 text-sm text-muted-foreground">{status.message}</p>
        )}
        {status?.checkedAt && (
          <p className="mt-1 text-xs text-muted-foreground/70">
            Last checked {new Date(status.checkedAt).toLocaleString()}
          </p>
        )}
      </div>

      <div className="mt-4 space-y-2">
        {(status?.checks ?? []).map((c) => (
          <div key={c.name} className="flex items-start gap-3 rounded-xl border border-border/60 bg-card/60 p-4">
            {c.ok
              ? <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-500" />
              : <XCircle className="mt-0.5 h-5 w-5 text-destructive" />}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium">{c.name}</span>
                <span className="text-xs text-muted-foreground">HTTP {c.status}</span>
                {c.blocked && <Badge variant="destructive" className="text-[10px]">Referrer Blocked</Badge>}
              </div>
              {c.detail && (
                <p className="mt-1 break-words text-xs text-muted-foreground">{c.detail}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {status && status.overall !== 'healthy' && (
        <div className="mt-6 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-5 w-5" />
            <h2 className="font-semibold">How to fix</h2>
          </div>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-foreground/90">
            <li>Open <strong>Google Cloud Console → APIs & Services → Credentials</strong>.</li>
            <li>Create a new API key (or edit existing) — set <strong>Application restrictions: None</strong> (server-side use).</li>
            <li>Enable: <em>Geocoding API</em>, <em>Places API (New)</em>, <em>Routes API</em>.</li>
            <li>In Lovable, open <strong>Connectors → Google Maps Platform</strong>, disconnect, then reconnect using <strong>Custom</strong> and paste the new key.</li>
            <li>Come back here and tap <RefreshCw className="inline h-3 w-3" /> to re-check.</li>
          </ol>
          <p className="mt-3 text-xs text-muted-foreground">
            Tip: The browser-restricted key is only valid for the Maps JS API. Server endpoints (Geocoding, Places, Routes) require an unrestricted or IP-restricted key.
          </p>
        </div>
      )}
    </div>
  );
}
