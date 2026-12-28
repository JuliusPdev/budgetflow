import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const ADDRESS = '#expenses';

/**
 * Whether the expenses page is open. It gets its own address (…/#expenses), so
 * the phone's back button and swipe leave the page instead of leaving the app.
 */
export function useExpensesPage(): { isOpen: boolean; open: () => void; close: () => void } {
  const [isOpen, setIsOpen] = useState(() => window.location.hash === ADDRESS);
  const wasOpen = useRef(isOpen);
  // Where you were on the main screen, to come back to the same spot.
  const mainScroll = useRef(0);

  useEffect(() => {
    const follow = () => setIsOpen(window.location.hash === ADDRESS);
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, []);

  useLayoutEffect(() => {
    if (wasOpen.current === isOpen) return;
    wasOpen.current = isOpen;
    window.scrollTo(0, isOpen ? 0 : mainScroll.current);
  }, [isOpen]);

  function open(): void {
    mainScroll.current = window.scrollY;
    window.history.pushState({ fromMain: true }, '', ADDRESS);
    setIsOpen(true);
  }

  function close(): void {
    const state: unknown = window.history.state;
    if (typeof state === 'object' && state !== null && 'fromMain' in state) {
      window.history.back();
      return;
    }
    // Opened straight from its address: there's no main screen to go back to yet.
    window.history.replaceState(null, '', window.location.pathname);
    setIsOpen(false);
  }

  return { isOpen, open, close };
}
