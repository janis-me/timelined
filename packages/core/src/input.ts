import type { KeyPress } from './bindings';

/** What an input event hit. An `itemEdge` is a ResizeHandle at the start or the end of an Item. */
export type Target =
  | { kind: 'item'; id: string }
  | { kind: 'itemEdge'; id: string; edge: 'start' | 'end' }
  | { kind: 'ruler' }
  | { kind: 'empty' };

/**
 * A neutral input event: an input that is already recognized, such as a click, with what it hit.
 * A positive `px` of a pan moves the Viewport to later times.
 * The `x` of a click is where the pointer was, in px from the left edge of the Viewport. A click on the Ruler moves the Clock
 * to the time there. A click on an Item selects it alone, with `mod` it toggles it, and with `shift` it selects the range
 * from the anchor to it. A click on empty space clears the Selection, unless `shift` or `mod` is held.
 * A drag starts where the pointer went down. Its `x` is in px from the left edge of the Viewport, and its `trackIndex` is the index
 * of the Track under the pointer, or `null` when it is over none. `dragStart` returns whether a drag started: the moves
 * and the end are for that drag. A drag on the Ruler moves the Clock with the pointer, from its start on. A drag on an Item
 * selects it, unless it is selected already, and is a Gesture that moves the selected Items: it commits when the drag ends,
 * and changes nothing when the drag ends cancelled. A drag on an edge of an Item is the same, with a Gesture that resizes
 * the selected Items at that edge. A click on an edge is a click on its Item. Both drags snap when the View snaps, and
 * `mod`, the Command key on Apple devices and Ctrl elsewhere, held during a move turns that around while it is held.
 * The `delta` of a zoom is in px of a wheel, and a negative value zooms in. Its `x` is in px from the left edge of the Viewport.
 */
export type ViewInput =
  | { type: 'click'; target: Target; x: number; shift?: boolean | undefined; mod?: boolean | undefined }
  | { type: 'dragStart'; target: Target; x: number; trackIndex: number | null }
  | { type: 'dragMove'; x: number; trackIndex: number | null; mod?: boolean | undefined }
  | { type: 'dragEnd'; cancelled: boolean }
  | { type: 'pan'; px: number }
  | { type: 'zoom'; delta: number; x: number }
  | ({ type: 'key' } & KeyPress);
