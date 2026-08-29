import i18n from '@/i18n';
import { Component, type ReactNode } from 'react';

interface Props { children: ReactNode; fallback?: ReactNode; resetKey?: string }
interface State { error: Error | null }

// In-memory buffer of recent uncaught errors. Useful for a future "send report"
// button or a dev-only debug panel. We deliberately do not POST anywhere
// without explicit user consent.
const errorBuffer: Array<{ at: number; msg: string; stack?: string; source: string }> = [];
const MAX_BUFFER = 25;

function pushError(source: string, msg: string, stack?: string) {
  errorBuffer.push({ at: Date.now(), msg, stack, source });
  if (errorBuffer.length > MAX_BUFFER) errorBuffer.shift();
  // eslint-disable-next-line no-console
  console.error(`[${source}] ${msg}`, stack || '');
}

export function getRecentErrors() {
  return [...errorBuffer];
}

if (typeof window !== 'undefined' && !(window as any).__routte_err_capture__) {
  (window as any).__routte_err_capture__ = true;
  window.addEventListener('error', (e) => {
    pushError('window.onerror', e.message, e.error?.stack);
  });
  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason;
    const msg = reason instanceof Error ? reason.message : String(reason);
    pushError('unhandledrejection', msg, reason?.stack);
  });
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack?: string }) {
    pushError('ErrorBoundary', error.message, error.stack || info.componentStack);
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  reset = () => this.setState({ error: null });

  render() {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback;
      const msg = this.state.error.message || '';
      const isChunkErr = /Importing a module script failed|Failed to fetch dynamically imported module|Loading chunk \d+ failed|error loading dynamically imported module/i.test(msg);

      // Auto-recover from transient chunk-load failures (network blip, deploy
      // happened mid-session). Reload once silently per session; if it still
      // fails we fall through and show the manual UI.
      if (isChunkErr && typeof window !== 'undefined') {
        try {
          const KEY = 'routte-chunk-reload-stamp';
          const stamp = sessionStorage.getItem(KEY);
          const now = Date.now();
          if (!stamp || now - parseInt(stamp, 10) > 60_000) {
            sessionStorage.setItem(KEY, String(now));
            // Defer so React finishes the error commit before navigating away
            setTimeout(() => window.location.reload(), 50);
            return (
              <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="w-8 h-8 rounded-full border-2 border-accent border-t-transparent animate-spin" />
              </div>
            );
          }
        } catch { /* noop */ }
      }

      const hardReload = () => {
        try {
          sessionStorage.removeItem('routte-chunk-reload-count');
          sessionStorage.removeItem('routte-chunk-reload-stamp');
        } catch {/* noop */}
        window.location.reload();
      };
      return (
        <div className="min-h-screen bg-background flex flex-col items-center justify-center px-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-accent/15 flex items-center justify-center mb-4 text-2xl">⚠️</div>
          <h1 className="text-xl font-display font-bold text-foreground mb-1">
            {isChunkErr ? i18n.t('system.chunkTitle') : i18n.t('system.errorTitle')}
          </h1>
          <p className="text-sm text-muted-foreground mb-6 max-w-xs">
            {isChunkErr ? i18n.t('system.chunkBody') : (msg || i18n.t('system.errorBody'))}
          </p>
          <div className="flex gap-2">
            {isChunkErr ? (
              <button onClick={hardReload} className="h-11 px-5 rounded-xl bg-gradient-accent text-accent-foreground text-sm font-bold glow-accent">
                {i18n.t('system.reload')}
              </button>
            ) : (
              <>
                <button onClick={this.reset} className="h-11 px-5 rounded-xl bg-gradient-accent text-accent-foreground text-sm font-bold glow-accent">
                  {i18n.t('system.tryAgain')}
                </button>
                <button onClick={() => { window.location.href = '/home'; }} className="h-11 px-5 rounded-xl border border-border surface-2 text-foreground text-sm font-bold">
                  {i18n.t('system.backHome')}
                </button>
              </>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
