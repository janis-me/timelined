import type { TimelineInstance } from '@timelined/core';
import type { Cleanup } from './cleanup';
import { writeWhilePlaying } from './playing';

/**
 * Keeps the text of an element at the current time, in the format of the TimeModel.
 * While the Clock is playing the text is written in every frame.
 */
export function followTime(timeline: TimelineInstance, element: HTMLElement): Cleanup {
  const write = (): void => {
    // The format takes whole times, and the Clock has fractions.
    const text = timeline.timeModel.format(Math.trunc(timeline.now()));
    if (element.textContent !== text) {
      element.textContent = text;
    }
  };
  const cleanups = [timeline.state.time.subscribe(write), writeWhilePlaying(timeline, write)];
  write();
  return () => {
    for (const cleanup of cleanups) {
      cleanup();
    }
  };
}
