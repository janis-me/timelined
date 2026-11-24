import type { View } from '@timelined/core';
import { type Cleanup, listen } from './cleanup';
import type { InputFrame } from './frame';
import { hitOf, type Registry, xOf } from './registry';

const MAIN_BUTTON = 0;
const MIDDLE_BUTTON = 1;
/** The bits of the buttons in `buttons`. */
const MAIN_BUTTON_DOWN = 1;
const MIDDLE_BUTTON_DOWN = 4;

/** What the pointer that is down does. `buttonDown` is the bit of its button, and `x` the last place of the pointer. */
type Active =
  /** The middle button pans. `x` is in px of the page. */
  | { kind: 'pan'; pointerId: number; buttonDown: number; x: number }
  /** A drag that the View handles. `x` is in px from the left edge of `area`, or null when the View has seen it. */
  | { kind: 'drag'; pointerId: number; buttonDown: number; area: Element; x: number | null };

/**
 * The clicks and the drags inside the root. One pointer is active at a time: a press while another one is down
 * starts nothing.
 */
export function listenForPointer(root: HTMLElement, view: View, registry: Registry, frame: InputFrame): Cleanup {
  let active: Active | null = null;

  const sendMove = (): void => {
    if (active?.kind === 'drag' && active.x !== null) {
      view.input({ type: 'dragMove', x: active.x });
      active.x = null;
    }
  };

  // The release is for an end without the pointer going up: the root would keep its events.
  const end = (cancelled: boolean, release: boolean): void => {
    if (!active) {
      return;
    }
    if (active.kind === 'drag') {
      if (!cancelled) {
        sendMove();
      }
      view.input({ type: 'dragEnd', cancelled });
    }
    // Not for a pointer that is gone, such as a finger that was lifted: the browser would throw.
    if (release && root.hasPointerCapture(active.pointerId)) {
      root.releasePointerCapture(active.pointerId);
    }
    active = null;
  };
  const endOf = (cancelled: boolean) => (event: PointerEvent) => {
    if (event.pointerId === active?.pointerId) {
      end(cancelled, false);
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
      if (active || !hit) {
        return;
      }
      const { pointerId } = event;
      const onRuler = hit.target.kind === 'ruler';
      if (event.button === MIDDLE_BUTTON && !onRuler) {
        // Some browsers start to scroll the page with the middle button.
        event.preventDefault();
        active = { kind: 'pan', pointerId, buttonDown: MIDDLE_BUTTON_DOWN, x: event.clientX };
      } else if (
        event.button === MAIN_BUTTON &&
        onRuler &&
        registry.rulers.get(hit.area)?.seekOnDrag &&
        view.input({ type: 'dragStart', target: hit.target, x: xOf(hit, event) })
      ) {
        active = { kind: 'drag', pointerId, buttonDown: MAIN_BUTTON_DOWN, area: hit.area, x: null };
      } else {
        return;
      }
      // On the root, so the moves arrive when the pointer leaves the element it went down on.
      root.setPointerCapture(pointerId);
    }),
    listen(root, 'pointermove', event => {
      if (event.pointerId !== active?.pointerId) {
        return;
      }
      // The release can be missed, for example when the capture failed and it happened outside the root.
      if ((event.buttons & active.buttonDown) === 0) {
        end(true, true);
      } else if (active.kind === 'pan') {
        frame.pan(active.x - event.clientX);
        active.x = event.clientX;
      } else {
        active.x = event.clientX - active.area.getBoundingClientRect().left;
        frame.schedule(sendMove);
      }
    }),
    listen(root, 'pointerup', endOf(false)),
    listen(root, 'pointercancel', endOf(true)),
    listen(root, 'lostpointercapture', endOf(true)),
  ];

  return () => {
    for (const stop of listeners) {
      stop();
    }
    end(true, true);
  };
}
