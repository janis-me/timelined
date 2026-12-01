import type { TimelineInstance } from '@timelined/core';
import { type Cleanup, combine } from './cleanup';
import { writeWhilePlaying } from './playing';

/**
 * Keeps the text of an element at the current time, in the format of the TimeModel.
 * While the Clock is playing the text is written in every frame. Returns the cleanup that stops it.
 */
export function followTime(timeline: TimelineInstance, element: HTMLElement): Cleanup {
  const write = (): void => {
    // The format takes whole times, and the Clock has fractions.
    const text = timeline.timeModel.format(Math.trunc(timeline.now()));
    if (element.textContent !== text) {
      element.textContent = text;
    }
  };
  const cleanup = combine([timeline.state.time.subscribe(write), writeWhilePlaying(timeline, write)]);
  write();
  return cleanup;
}
