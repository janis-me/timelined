import type { TimelineInstance } from '@timelined/core';
import type { Cleanup } from './cleanup';

/** Calls `write` in every frame while the Clock is playing. The time of the state is too coarse for what moves with it. */
export function writeWhilePlaying(timeline: TimelineInstance, write: () => void): Cleanup {
  let frame: number | null = null;
  const follow = (): void => {
    const playing = timeline.state.playing.get();
    if (playing && frame === null) {
      frame = requestAnimationFrame(function step() {
        write();
        frame = requestAnimationFrame(step);
      });
    } else if (!playing && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };
  const unsubscribe = timeline.state.playing.subscribe(follow);
  follow();
  return () => {
    unsubscribe();
    if (frame !== null) {
      cancelAnimationFrame(frame);
    }
  };
}
