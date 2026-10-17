// Walk Mode access. Free for everyone until the end of January 2027 (Bangkok
// time), then part of Routte Pro. generate-route enforces the same date with
// WALK_FREE_UNTIL — the app only decides what to show; the server decides.

/** Last moment Walk Mode is free for everyone (Asia/Bangkok). */
export const WALK_FREE_UNTIL = '2027-01-31T23:59:59+07:00';
const UNTIL_MS = Date.parse(WALK_FREE_UNTIL);

/** Is Walk Mode free for everyone at `now`? */
export const isWalkFree = (now: Date | number = Date.now()): boolean =>
  (typeof now === 'number' ? now : now.getTime()) <= UNTIL_MS;

/** Server codes that mean "Walk Mode needs Pro" (or the free allowance is spent). */
export const isWalkPaywallCode = (code?: string | null): boolean =>
  code === 'free_limit' || code === 'pro_required' || code === 'walk_pro_only' || code === 'walk_pro';
