import { type Cleanup, listen } from './cleanup';
import type { InputFrame } from './frame';
import { laneOf, type Registry, xOf } from './registry';

/** The px of one line, for a wheel that counts its delta in lines. */
const LINE_PX = 16;

/** A wheel over a lane pans, and with Ctrl or Meta it zooms at the pointer. */
export function listenForWheel(root: HTMLElement, registry: Registry, frame: InputFrame): Cleanup {
  return listen(
    root,
    'wheel',
    event => {
      const lane = laneOf(registry, root, event.target);
      if (!lane) {
        return;
      }
      const px = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PX : 1;
      if ((event.ctrlKey || event.metaKey) && event.deltaY !== 0) {
        frame.zoom(event.deltaY * px, xOf(lane, event));
      } else if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        frame.pan(event.deltaX * px);
      } else if (event.shiftKey) {
        // Chrome and Safari on macOS turn a wheel with Shift into a horizontal one themselves. Others keep it vertical.
        frame.pan(event.deltaY * px);
      } else {
        return;
      }
      event.preventDefault();
    },
    { passive: false },
  );
}
