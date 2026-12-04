import type { Clock } from '@timelined/react';
import { useEffect } from 'react';

/** Plays `clock` once the page is in the browser, unless the user asks for reduced motion. Pauses it on unmount. */
export function useAutoplay(clock: Clock): void {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    clock.play();
    return () => clock.pause();
  }, [clock]);
}
