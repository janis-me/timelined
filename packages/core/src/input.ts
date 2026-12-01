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
 * The `x` of a click is where the pointer was, in px from the left edge of the Viewport. A drag starts where the pointer
 * went down. Its `x` is in px from the left edge of the Viewport, and its `trackIndex` is the index of the Track under
 * the pointer, or `null` when it is over none. `mod` is the Command key on Apple devices and Ctrl elsewhere.
 * A click and the start of a drag go to the pointer handlers of the Plugins, the last Plugin first, and the View maps
 * nothing itself. `click` returns whether a handler took it, and `dragStart` whether a drag started: the moves and the
 * end are for that drag. The Plugins of `editorPreset`: a click or a drag on the Ruler moves the Clock (playback); a
 * click on an Item selects it alone, with `mod` toggles it and with `shift` selects the range from the anchor, and a
 * click on empty space clears the Selection unless `shift` or `mod` is held (selection); a drag on an Item moves the
 * selected Items and one on an edge resizes them, both snapping when the View snaps, with `mod` turning that around
 * (editing).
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
