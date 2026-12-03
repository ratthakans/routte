// Partner attribution (hotel, creator, OTA), kept apart from lib/pass so every public page can run it without loading
// the pass code. The first `?ref=` seen starts a 30-day window; later links inside it don't replace it.

const REF_KEY = 'routte_pass_ref';
export const REF_WINDOW_DAYS = 30;

const CODE = /^[a-z0-9-]+$/;

export function captureRef(now = Date.now()): string | null {
  try {
    const stored = localStorage.getItem(REF_KEY);
    let cur: { code: string; ts: number } | null = null;
    try { cur = JSON.parse(stored || 'null'); } catch { cur = null; }
    if (cur && (typeof cur.code !== 'string' || typeof cur.ts !== 'number')) cur = null;
    // Earlier builds stored the bare code: keep it, and start its window now.
    if (!cur && stored && CODE.test(stored)) { cur = { code: stored, ts: now }; localStorage.setItem(REF_KEY, JSON.stringify(cur)); }
    if (cur && now - cur.ts > REF_WINDOW_DAYS * 864e5) cur = null;
    const clean = new URLSearchParams(window.location.search).get('ref')?.trim().toLowerCase().slice(0, 40);
    if (!cur && clean && CODE.test(clean)) {
      cur = { code: clean, ts: now };
      localStorage.setItem(REF_KEY, JSON.stringify(cur));
    }
    return cur?.code ?? null;
  } catch { return null; }
}
