import type { NoCommands } from './commands';
import type { Target } from './input';
import type { AnyItem } from './records';
import type { Snap } from './snapping';
import type { TimelineInstance } from './timeline';
import type { View } from './view';

/** Where a pointer went down for a drag, with what it hit. `x` is in px from the left edge of the Viewport. */
export interface PointerDown {
  target: Target;
  x: number;
  /** The time at `x`. */
  time: number;
  /** The index of the Track under the pointer, or `null` when it is over none. */
  trackIndex: number | null;
}

/** Where the pointer of a drag is now. */
export interface PointerMove {
  x: number;
  /** The time at `x`, which changes also without a move when the View pans or zooms. */
  time: number;
  trackIndex: number | null;
  /** Whether the Command key on Apple devices, or Ctrl elsewhere, is held. */
  mod: boolean;
}

/** A click, with what it hit. */
export interface PointerClick {
  target: Target;
  x: number;
  time: number;
  shift: boolean;
  mod: boolean;
}

/** A drag that a handler took. The View calls it until the drag ends. */
export interface DragSession {
  /**
   * For each move of the pointer, and again when the View pans or zooms under a pointer that stands still. False ends
   * the drag without `end` or `cancel`, for example after a key cancelled what the drag edits.
   */
  // biome-ignore lint/suspicious/noConfusingVoidType: a session that never ends a drag on its own returns nothing.
  move(at: PointerMove): boolean | void;
  /** The pointer went up: the drag is done. */
  end(): void;
  /** The drag was cancelled, for example because the pointer was lost. */
  cancel(): void;
}

/** What a handler gets besides the event. `TCommands` are the Commands that it may run through the Timeline. */
export interface PointerContext<TItem extends AnyItem = AnyItem, TCommands extends object = NoCommands> {
  timeline: TimelineInstance<TItem, TCommands>;
  view: View;
  /**
   * How a drag snaps in this View. `reach` is how far in time an edge snaps, or `null` when a move with this state of
   * the Mod key does not snap: the View option `snap`, which Mod turns around while it is held. `show` sets
   * `view.state.snap`, which the snap guide follows, while the Timeline has a Preview.
   *
   * Temporary: it is here because the snap options and the snap guide still belong to the View. It goes when snapping
   * leaves the View and the guide becomes state of a Plugin (`feat/plugin-element-state`), so do not build on it.
   */
  snap: { reach(mod: boolean): number | null; show(snap: Snap | null): void };
}

/**
 * Takes presses of a pointer in a View. The handlers of a later Plugin get a press first, and the first one that takes
 * it wins: `click` by returning true, `drag` by returning a session. A drag starts once the pointer moved far enough
 * from where it went down, and a press that started no drag is a click.
 */
export interface PointerHandler<TItem extends AnyItem = AnyItem, TCommands extends object = NoCommands> {
  click?(event: PointerClick, context: PointerContext<TItem, TCommands>): boolean;
  drag?(start: PointerDown, context: PointerContext<TItem, TCommands>): DragSession | null;
}
