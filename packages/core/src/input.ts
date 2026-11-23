/** What an input event hit. */
export type Target = { kind: 'item'; id: string } | { kind: 'ruler' } | { kind: 'empty' };

/**
 * A neutral input event: an input that is already recognized, such as a click, with what it hit.
 * A positive `px` of a pan moves the Viewport to later times.
 * The `x` of a click is where the pointer was, in px from the left edge of the Viewport. A click on the Ruler moves the Clock
 * to the time there.
 * The `delta` of a zoom is in px of a wheel, and a negative value zooms in. Its `x` is in px from the left edge of the Viewport.
 */
export type ViewInput =
  | { type: 'click'; target: Target; x: number }
  | { type: 'pan'; px: number }
  | { type: 'zoom'; delta: number; x: number };
