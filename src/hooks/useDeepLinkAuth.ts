// Listens for custom-scheme deep links (routte://...) opened on native.
// When the OS reopens the app after an email confirmation, password reset,
// or OAuth redirect, we complete the Supabase session and route the user in.
//
// No-op on the web — appUrlOpen never fires outside a native webview.
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App, type URLOpenListenerEvent } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { toast } from 'sonner';
import i18n from '@/i18n';
import { completeSessionFromUrl } from '@/lib/nativeAuth';

export function useDeepLinkAuth() {
  const navigate = useNavigate();
  // Read through a ref so the listener is registered exactly once. With
  // `navigate` as a dependency it was torn down and re-added whenever the
  // router handed out a new function — and a link opened in that gap was lost.
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let disposed = false;
    let remove: (() => void) | undefined;

    const handler = async (event: URLOpenListenerEvent) => {
      try {
        const route = await completeSessionFromUrl(event.url);
        // Close the system browser opened for OAuth (no-op if none).
        Browser.close().catch(() => {});
        if (route) navigateRef.current(route, { replace: true });
      } catch {
        Browser.close().catch(() => {});
        toast.error(i18n.t('auth.linkFailed'));
      }
    };

    // addListener resolves later; if this effect was already cleaned up by
    // then, there is no cleanup left to call — remove the handle right away.
    App.addListener('appUrlOpen', handler).then((listener) => {
      if (disposed) void listener.remove();
      else remove = () => { void listener.remove(); };
    });

    return () => {
      disposed = true;
      remove?.();
    };
  }, []);
}
