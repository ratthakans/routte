import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export type MapsCheck = {
  name: string;
  ok: boolean;
  status: number;
  blocked: boolean;
  detail?: string;
};

export type MapsStatus = {
  overall: 'healthy' | 'blocked' | 'degraded' | 'missing_credentials' | 'unknown';
  message: string;
  checks: MapsCheck[];
  checkedAt?: string;
};

const CACHE_KEY = 'routte-maps-status';
const TTL_MS = 5 * 60 * 1000;

export function useMapsStatus(auto = true) {
  const [status, setStatus] = useState<MapsStatus | null>(() => {
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const { data, ts } = JSON.parse(raw);
      if (Date.now() - ts < TTL_MS) return data;
    } catch {}
    return null;
  });
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('maps-status');
      if (error) throw error;
      setStatus(data as MapsStatus);
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() }));
    } catch {
      // Not reaching the status probe (offline, rate-limited at a shared IP)
      // says nothing about Maps itself — it must never surface as an alarm.
      setStatus({ overall: 'unknown', message: '', checks: [] });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (auto && !status) refresh();
  }, [auto, status, refresh]);

  return { status, loading, refresh };
}
