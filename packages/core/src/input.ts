import type { KeyPress } from './bindings';
import type { PointerModifiers } from './pointer';

/** What an input event hit. An `itemEdge` is a ResizeHandle at the start or the end of an Item. */
export type Target =
  | { kind: 'item'; id: string }
  | { kind: 'itemEdge'; id: string; edge: 'start' | 'end' }
  | { kind: 'ruler' }
  | { kind: 'empty' };

/**
 * A neutral input event: an input that is already recognized, such as a click, with what it hit. Every `x` is in px
 * from the left edge of the Viewport. `shift`, `alt` and `mod` are the modifier keys of a pointer event, not held
 * without them, and `mod` is the Command key on Apple devices and Ctrl elsewhere. A click and
 * the start of a drag go to the pointer handlers of the Plugins, the last Plugin first: the View maps nothing itself.
 */
export type ViewInput =
  /** A click where the pointer was. It goes to the handlers until one takes it, and `input` returns whether one did. */
  | ({ type: 'click'; target: Target; x: number } & Partial<PointerModifiers>)
  /**
   * The start of a drag, where the pointer went down. `trackIndex` is the index of the Track under the pointer, or
   * `null` when it is over none. It goes to the handlers until one takes it, and `input` returns whether a drag
   * started.
   */
  | ({ type: 'dragStart'; target: Target; x: number; trackIndex: number | null } & Partial<PointerModifiers>)
  /** A move of the pointer of the drag that started last. */
  | ({ type: 'dragMove'; x: number; trackIndex: number | null } & Partial<PointerModifiers>)
  /** The end of the drag that started last, or its cancel when `cancelled` is true. */
  | { type: 'dragEnd'; cancelled: boolean }
  /** Moves the Viewport by `px`. A positive value moves it to later times. */
  | { type: 'pan'; px: number }
  /** Zooms around `x`. `delta` is in px of a wheel, and a negative value zooms in. */
  | { type: 'zoom'; delta: number; x: number }
  /** The start of a pinch: two fingers went down. `x` is the point between them. */
  | { type: 'pinchStart'; x: number }
  /**
   * A move of the fingers of the pinch that started last. `scale` is their distance divided by their distance at the
   * start of the pinch, so a value above 1 zooms in, and `x` is the point between them now: the time that was between
   * them at the start stays between them, which also pans. `input` returns false without a pinch.
   */
  | { type: 'pinchMove'; x: number; scale: number }
  /** The end of the pinch that started last. */
  | { type: 'pinchEnd' }
  /** A press of a key. It runs the Command of its Binding, and `input` returns false for a key without one. */
  | ({ type: 'key' } & KeyPress);
