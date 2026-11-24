import type { KeyPress } from './bindings';

/** What an input event hit. */
export type Target = { kind: 'item'; id: string } | { kind: 'ruler' } | { kind: 'empty' };

/**
 * A neutral input event: an input that is already recognized, such as a click, with what it hit.
 * A positive `px` of a pan moves the Viewport to later times.
 * The `x` of a click is where the pointer was, in px from the left edge of the Viewport. A click on the Ruler moves the Clock
 * to the time there.
 * A drag starts where the pointer went down, and its `x` is in px from the left edge of the Viewport. `dragStart` returns
 * whether a drag started: the moves and the end are for that drag. A drag on the Ruler moves the Clock with the pointer,
 * from its start on. A drag that ends cancelled leaves what it has not changed yet as it is.
 * The `delta` of a zoom is in px of a wheel, and a negative value zooms in. Its `x` is in px from the left edge of the Viewport.
 */
export type ViewInput =
  | { type: 'click'; target: Target; x: number }
  | { type: 'dragStart'; target: Target; x: number }
  | { type: 'dragMove'; x: number }
  | { type: 'dragEnd'; cancelled: boolean }
  | { type: 'pan'; px: number }
  | { type: 'zoom'; delta: number; x: number }
  | ({ type: 'key' } & KeyPress);
