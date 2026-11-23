import type { View } from '@timelined/core';
import { type Cleanup, listen } from './cleanup';
import type { InputFrame } from './frame';
import { hitOf, type Registry, xOf } from './registry';

const MIDDLE_BUTTON = 1;
/** The bit of the middle button in `buttons`. */
const MIDDLE_BUTTON_DOWN = 4;

/** The clicks and the drags inside the lanes. There is one drag at a time: a press during a drag starts none. */
export function listenForPointer(root: HTMLElement, view: View, registry: Registry, frame: InputFrame): Cleanup {
  // A drag with the middle button pans. `x` is the last position of its pointer.
  let drag: { pointerId: number; x: number } | null = null;

  // The release is for a drag that ends without the pointer going up: the root would keep its events.
  const endDrag = (release: boolean): void => {
    // Not for a pointer that is gone, such as a finger that was lifted: the browser would throw.
    if (drag && release && root.hasPointerCapture(drag.pointerId)) {
      root.releasePointerCapture(drag.pointerId);
    }
    drag = null;
  };
  const endDragOf = (event: PointerEvent): void => {
    if (event.pointerId === drag?.pointerId) {
      endDrag(false);
    }
  };

  const listeners = [
    listen(root, 'click', event => {
      const hit = hitOf(registry, root, event.target);
      if (hit) {
        view.input({ type: 'click', target: hit.target, x: xOf(hit, event) });
      }
    }),
    listen(root, 'pointerdown', event => {
      const hit = hitOf(registry, root, event.target);
      if (drag || event.button !== MIDDLE_BUTTON || !hit || hit.target.kind === 'ruler') {
        return;
      }
      // Some browsers start to scroll the page with the middle button.
      event.preventDefault();
      drag = { pointerId: event.pointerId, x: event.clientX };
      root.setPointerCapture(event.pointerId);
    }),
    listen(root, 'pointermove', event => {
      if (event.pointerId !== drag?.pointerId) {
        return;
      }
      // The release can be missed, for example when the capture failed and it happened outside the root.
      if ((event.buttons & MIDDLE_BUTTON_DOWN) === 0) {
        endDrag(true);
        return;
      }
      frame.pan(drag.x - event.clientX);
      drag.x = event.clientX;
    }),
    listen(root, 'pointerup', endDragOf),
    listen(root, 'pointercancel', endDragOf),
    listen(root, 'lostpointercapture', endDragOf),
  ];

  return () => {
    for (const stop of listeners) {
      stop();
    }
    endDrag(true);
  };
}
