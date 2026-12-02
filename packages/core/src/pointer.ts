import type { NoCommands } from './commands';
import type { Target } from './input';
import type { Item } from './records';
import type { TimelineInstance } from './timeline';
import type { View } from './view';

/** The modifier keys held with a pointer event. `mod` is the Command key on Apple devices, and Ctrl elsewhere. */
export interface PointerModifiers {
  shift: boolean;
  alt: boolean;
  mod: boolean;
}

/** Where a pointer went down for a drag, with what it hit and the modifier keys. */
export interface PointerDown extends PointerModifiers {
  /** What the pointer went down on. */
  target: Target;
  /** In px from the left edge of the Viewport. */
  x: number;
  /** The time at `x`. */
  time: number;
  /** The index of the Track under the pointer, or `null` when it is over none. */
  trackIndex: number | null;
}

/**
 * Where the pointer of a drag is now, with the modifier keys, which can change while it stands still: a pan, a zoom or
 * a key sends a move too.
 */
export interface PointerMove extends PointerModifiers {
  /** In px from the left edge of the Viewport. */
  x: number;
  /** The time at `x`, which changes also without a move when the View pans or zooms. */
  time: number;
  /** The index of the Track under the pointer, or `null` when it is over none. */
  trackIndex: number | null;
}

/** A click, with what it hit and the modifier keys. */
export interface PointerClick extends PointerModifiers {
  /** What the pointer clicked. */
  target: Target;
  /** In px from the left edge of the Viewport. */
  x: number;
  /** The time at `x`. */
  time: number;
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
export interface PointerContext<TItem extends Item = Item, TCommands extends object = NoCommands> {
  timeline: TimelineInstance<TItem, TCommands>;
  /** The View that the pointer is in. */
  view: View;
}

/**
 * Takes presses of a pointer in a View. The handlers of a later Plugin get a press first, and the first one that takes
 * it wins: `click` by returning true, `drag` by returning a session. A drag starts once the pointer moved far enough
 * from where it went down, and a press that started no drag is a click.
 */
export interface PointerHandler<TItem extends Item = Item, TCommands extends object = NoCommands> {
  press?(event: PointerClick, context: PointerContext<TItem, TCommands>): void;
  click?(event: PointerClick, context: PointerContext<TItem, TCommands>): boolean;
  drag?(start: PointerDown, context: PointerContext<TItem, TCommands>): DragSession | null;
}
