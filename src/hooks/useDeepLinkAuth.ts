// Listens for custom-scheme deep links (routte://...) opened on native.
// When the OS reopens the app after an email confirmation, password reset,
// or OAuth redirect, we complete the Supabase session and route the user in.
//
// No-op on the web — appUrlOpen never fires outside a native webview.
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { App, type URLOpenListenerEvent } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { toast } from 'sonner';
import { completeSessionFromUrl } from '@/lib/nativeAuth';

export function useDeepLinkAuth() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let cleanup: (() => void) | undefined;

    const handler = async (event: URLOpenListenerEvent) => {
      try {
        const route = await completeSessionFromUrl(event.url);
        // Close the system browser opened for OAuth (no-op if none).
        Browser.close().catch(() => {});
        if (route) navigate(route, { replace: true });
      } catch {
        toast.error('Sign-in link could not be completed. Please try again.');
      }
    };

    App.addListener('appUrlOpen', handler).then((listener) => {
      cleanup = () => listener.remove();
    });

    return () => cleanup?.();
  }, [navigate]);
}
