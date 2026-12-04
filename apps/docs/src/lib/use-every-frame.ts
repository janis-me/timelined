import { type TimelineInstance, useTimeline } from '@timelined/react';
import { useEffect, useRef } from 'react';

/**
 * Calls `write` in every frame while the Clock of the Timeline above plays, and once on a seek or a pause: for what
 * follows the time in the page, written to elements and not rendered, as `@timelined/dom` does with the Playhead.
 * `write` can change between renders; the latest one is called.
 */
export function useEveryFrame(write: (timeline: TimelineInstance) => void): void {
  const timeline = useTimeline();
  const latest = useRef(write);
  useEffect(() => {
    latest.current = write;
  });
  useEffect(() => {
    let request = 0;
    const call = (): void => latest.current(timeline);
    const step = (): void => {
      call();
      // `write` can pause the Clock, as the showreel does at its end: then no frame follows.
      if (timeline.state.playing.get()) {
        request = requestAnimationFrame(step);
      }
    };
    const follow = (playing: boolean): void => {
      cancelAnimationFrame(request);
      if (playing) {
        request = requestAnimationFrame(step);
      }
    };
    call();
    follow(timeline.state.playing.get());
    const stops = [timeline.state.playing.subscribe(follow), timeline.state.time.subscribe(call)];
    return () => {
      for (const stop of stops) {
        stop();
      }
      cancelAnimationFrame(request);
    };
  }, [timeline]);
}
