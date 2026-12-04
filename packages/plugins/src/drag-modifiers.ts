import type { Item, Snap, TimelineInstance, View } from '@timelined/core';
import type { GestureChange } from './change';

/** What a drag modifier gets besides the change. New fields may be added to the context. */
export interface DragModifierContext<TItem extends Item = Item> {
  /** The Timeline of the drag. */
  timeline: TimelineInstance<TItem>;
  /** The View of the drag, for its zoom. */
  view: View;
  /** The Items that move. */
  items: readonly TItem[];
  /** Whether the Command key on Apple devices, or Ctrl elsewhere, is held. */
  mod: boolean;
}

/**
 * Changes the change of a pointer drag before the Constraints, for each move of the pointer, as the snapping Plugin
 * snaps it. Keys do not go through it.
 */
export interface DragModifier<TItem extends Item = Item> {
  /** Names the modifier, so a list can replace one. */
  key: string;
  /**
   * Returns the change to show, of the kind it got, and where it snapped, for the snap guide. A later modifier that
   * changes the change takes the snap away, unless it gives its own.
   */
  modify(
    change: GestureChange,
    context: DragModifierContext<TItem>,
  ): { change: GestureChange; snap?: Snap | undefined };
}

declare module '@timelined/core' {
  interface PluginLists<_TItem extends Item = Item> {
    /** What changes a pointer drag before the Constraints, in order, such as the snap of the snapping Plugin. */
    dragModifiers: DragModifier<_TItem>;
  }
}

const sameChange = (a: GestureChange, b: GestureChange): boolean =>
  a.kind === b.kind &&
  a.delta === b.delta &&
  (a.kind === 'move' ? b.kind === 'move' && a.trackDelta === b.trackDelta : b.kind === 'resize' && a.edge === b.edge);

/** The change of a drag after every drag modifier of the Timeline, in order, with where it snapped. */
export function modified<TItem extends Item>(
  change: GestureChange,
  context: DragModifierContext<TItem>,
): { change: GestureChange; snap: Snap | undefined } {
  let current = change;
  let snap: Snap | undefined;
  for (const modifier of context.timeline.state.config.get().lists.dragModifiers ?? []) {
    // A copy, so a modifier that changes the change in place is seen as a change too.
    const before = { ...current };
    const result = modifier.modify(current, context);
    if (result.snap) {
      snap = result.snap;
    } else if (!sameChange(result.change, before)) {
      snap = undefined;
    }
    current = result.change;
  }
  return { change: current, snap };
}
