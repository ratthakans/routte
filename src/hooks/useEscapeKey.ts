import { useEffect } from 'react';

/**
 * Close a dismissable sheet/modal when:
 *  - the user presses Escape
 * Returns nothing — wire `onClose` yourself for outside-click & swipe-down.
 */
export const useEscapeKey = (open: boolean, onClose: () => void) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
};
