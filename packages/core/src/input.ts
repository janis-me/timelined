import type { KeyPress } from './bindings';

/** What an input event hit. */
export type Target = { kind: 'item'; id: string } | { kind: 'ruler' } | { kind: 'empty' };

/**
 * A neutral input event: an input that is already recognized, such as a click, with what it hit.
 * A positive `px` of a pan moves the Viewport to later times.
 * The `x` of a click is where the pointer was, in px from the left edge of the Viewport. A click on the Ruler moves the Clock
 * to the time there.
 * A drag starts where the pointer went down. Its `x` is in px from the left edge of the Viewport, and its `trackIndex` is the index
 * of the Track under the pointer, or `null` when it is over none. `dragStart` returns whether a drag started: the moves
 * and the end are for that drag. A drag on the Ruler moves the Clock with the pointer, from its start on. A drag on an Item
 * selects it, unless it is selected already, and is a Gesture that moves the selected Items: it commits when the drag ends,
 * and changes nothing when the drag ends cancelled.
 * The `delta` of a zoom is in px of a wheel, and a negative value zooms in. Its `x` is in px from the left edge of the Viewport.
 */
export type ViewInput =
  | { type: 'click'; target: Target; x: number }
  | { type: 'dragStart'; target: Target; x: number; trackIndex: number | null }
  | { type: 'dragMove'; x: number; trackIndex: number | null }
  | { type: 'dragEnd'; cancelled: boolean }
  | { type: 'pan'; px: number }
  | { type: 'zoom'; delta: number; x: number }
  | ({ type: 'key' } & KeyPress);
