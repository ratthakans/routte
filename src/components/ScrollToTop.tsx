import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Scrolls the window to the top whenever the route changes.
 * Mount once inside BrowserRouter.
 */
const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    // The first scroll can land before the incoming screen has laid out (route
    // views hydrate their stops/images after mount), which left the page
    // sitting mid-screen after "generating" handed off to /route. Re-assert on
    // the next frame, once that layout has settled.
    const raf = requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'auto' }));
    return () => cancelAnimationFrame(raf);
  }, [pathname]);
  return null;
};

export default ScrollToTop;
