import type { View } from '@timelined/core';

/** How close to an edge of the lanes, in px, a drag pans the View. */
const EDGE_PX = 40;

/** The pan in px per second with the pointer at the edge or beyond it. Closer to the middle it is slower. */
const MAX_PX_PER_SECOND = 1200;

/** A frame that took longer, as in a tab in the background, pans as far as one of this many seconds. */
const MAX_FRAME_SECONDS = 0.1;

/** Pans the View while the pointer of a drag is near an edge of the lanes, so a drag reaches times off screen. */
export interface AutoScroll {
  /** Where the pointer is, in px from the left edge of the lanes, which are `width` px wide. */
  follow(x: number, width: number): void;
  /** Stops panning, as at the end of the drag. */
  stop(): void;
}

/** `move` sends the drag on after a pan and returns whether it goes on: the View can end it, as on Escape. */
export function createAutoScroll(view: View, move: () => boolean): AutoScroll {
  // In px per second: negative to earlier times, 0 while the pointer is away from the edges.
  let speed = 0;
  let frame: number | null = null;
  let last = 0;

  // The pan bounds stop the pan, and the drag follows the time that is under the pointer now.
  const step = (now: number): void => {
    const seconds = Math.min((now - last) / 1000, MAX_FRAME_SECONDS);
    last = now;
    view.input({ type: 'pan', px: speed * seconds });
    frame = null;
    if (!move()) {
      stop();
    } else if (speed !== 0) {
      frame = requestAnimationFrame(step);
    }
  };

  const stop = (): void => {
    speed = 0;
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };

  return {
    follow(x, width) {
      // How far into the band at an edge the pointer is: negative at the left edge, positive at the right one.
      const into = Math.min(x - EDGE_PX, 0) + Math.max(x - (width - EDGE_PX), 0);
      speed = Math.sign(into) * MAX_PX_PER_SECOND * Math.min(1, Math.abs(into) / EDGE_PX);
      if (speed === 0) {
        stop();
      } else if (frame === null) {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    },
    stop,
  };
}
