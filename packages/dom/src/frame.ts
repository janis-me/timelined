import type { View } from '@timelined/core';

/**
 * Wheel and pointer events arrive more often than frames. What they add up to is collected here
 * and sent to the View once per frame.
 */
export interface InputFrame {
  /** Adds px to the pan of the next frame. */
  pan(px: number): void;
  /** Adds to the zoom of the next frame. `x` is its anchor, in px from the left edge of the lanes. */
  zoom(delta: number, x: number): void;
  /** Calls `send` in the next frame, after the pan and the zoom. Once, however often it is asked for before that frame. */
  schedule(send: () => void): void;
  /** Sends what was collected now and not in the next frame, for an input that counts from where the View is. */
  flush(): void;
  /** Cancels the next frame, with what was collected for it. */
  stop(): void;
}

export function createInputFrame(view: View): InputFrame {
  let pan = 0;
  let zoom = { delta: 0, x: 0 };
  const scheduled = new Set<() => void>();
  let frame: number | null = null;

  const send = (): void => {
    const input = { pan, zoom, scheduled: [...scheduled] };
    frame = null;
    pan = 0;
    zoom = { delta: 0, x: 0 };
    scheduled.clear();
    // The anchor of the zoom is in px, so it is still under the pointer after the pan.
    if (input.pan !== 0) {
      view.input({ type: 'pan', px: input.pan });
    }
    if (input.zoom.delta !== 0) {
      view.input({ type: 'zoom', ...input.zoom });
    }
    for (const run of input.scheduled) {
      run();
    }
  };
  const request = (): void => {
    frame ??= requestAnimationFrame(send);
  };

  return {
    pan(px) {
      pan += px;
      request();
    },
    zoom(delta, x) {
      zoom = { delta: zoom.delta + delta, x };
      request();
    },
    schedule(run) {
      scheduled.add(run);
      request();
    },
    flush() {
      if (frame !== null) {
        cancelAnimationFrame(frame);
        send();
      }
    },
    stop() {
      if (frame !== null) {
        cancelAnimationFrame(frame);
      }
    },
  };
}
