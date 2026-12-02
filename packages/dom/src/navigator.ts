import type { View } from '@timelined/core';
import { type Cleanup, combine, listen } from './cleanup';

const MAIN_BUTTON = 0;
const MAIN_BUTTON_DOWN = 1;

/**
 * The input of a Navigator: a drag of the thumb pans the View by the part of the extent that the pointer moves, and a
 * press beside the thumb centers the View on the time there first, so a drag goes on from it.
 */
export function listenForNavigator(track: HTMLElement, thumb: HTMLElement, view: View): Cleanup {
  // The extent is kept from the press: the visible times are part of it, so it changes while the drag pans.
  let drag: { pointerId: number; x: number; start: number; timePerPx: number } | null = null;

  /** Pans the View so that its left edge is at `start`. The pan bounds hold it. */
  const panTo = (start: number): void => {
    const { start: current, zoom } = view.state.viewport.get();
    view.input({ type: 'pan', px: (start - current) * zoom });
  };

  const end = (event: PointerEvent): void => {
    if (event.pointerId === drag?.pointerId) {
      drag = null;
    }
  };

  return combine([
    listen(track, 'pointerdown', event => {
      const extent = view.state.extent.get();
      const box = track.getBoundingClientRect();
      if (drag || event.button !== MAIN_BUTTON || !extent || box.width === 0) {
        return;
      }
      // No text selection and no native drag while the pointer moves.
      event.preventDefault();
      const timePerPx = (extent.end - extent.start) / box.width;
      if (!(event.target instanceof Node && thumb.contains(event.target))) {
        const time = extent.start + (event.clientX - box.left) * timePerPx;
        panTo(time - view.state.width.get() / view.state.viewport.get().zoom / 2);
      }
      drag = { pointerId: event.pointerId, x: event.clientX, start: view.state.viewport.get().start, timePerPx };
      // On the track, so the moves arrive when the pointer leaves it.
      track.setPointerCapture(event.pointerId);
    }),
    listen(track, 'pointermove', event => {
      if (event.pointerId !== drag?.pointerId) {
        return;
      }
      // The release can be missed, as outside the page.
      if ((event.buttons & MAIN_BUTTON_DOWN) === 0) {
        drag = null;
        return;
      }
      panTo(drag.start + (event.clientX - drag.x) * drag.timePerPx);
    }),
    listen(track, 'pointerup', end),
    listen(track, 'pointercancel', end),
    listen(track, 'lostpointercapture', end),
  ]);
}
