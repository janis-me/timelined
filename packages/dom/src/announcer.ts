import type { TimelineInstance } from '@timelined/core';
import type { Cleanup } from './cleanup';

/**
 * How long a text waits before it goes into the live region. Safari misses a change right after the region was
 * emptied, and quick steps such as a held arrow key collapse into their last text.
 */
const DELAY_MS = 150;

/**
 * Writes the announcements of a Timeline into the registered live regions. A region is emptied at once and gets the
 * text after a moment, so a text that is the same as the one before is announced again.
 */
export function writeAnnouncements(timeline: TimelineInstance, regions: Map<HTMLElement, object>): Cleanup {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = timeline.on('announce', ({ message }) => {
    for (const region of regions.keys()) {
      region.textContent = '';
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      for (const region of regions.keys()) {
        region.textContent = message;
      }
    }, DELAY_MS);
  });
  return () => {
    stop();
    clearTimeout(timer);
  };
}
