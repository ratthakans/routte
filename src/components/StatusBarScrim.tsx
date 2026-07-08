/**
 * Fixed scrim under the iOS/Android status bar (clock + battery).
 *
 * The native StatusBar runs with overlay:true, so page content scrolls
 * underneath it — safe-area padding only offsets the *initial* position.
 * This blurred strip keeps scrolled text readable behind the system UI on
 * every screen. Height comes from env(safe-area-inset-top), so it renders
 * as 0px on desktop browsers and non-notch devices (no visual change there).
 */
const StatusBarScrim = () => (
  <div
    aria-hidden
    className="fixed top-0 inset-x-0 z-[60] pointer-events-none backdrop-blur-md bg-background/70"
    style={{ height: 'env(safe-area-inset-top, 0px)' }}
  />
);

export default StatusBarScrim;
