// Funnel events (pass_*): not wired on the Next site yet. Keeps the call sites identical to the Vite site's; swap in a
// POST to the analytics_events table (or a function) when the web analytics plan lands.
export function track(_event: string, _props?: Record<string, unknown>) { /* no-op */ }
