import type { ItemOptions, TimelineInstance } from '@timelined/core';

/** The options of an Item that the Plugins of this package read: what input may do to it. */
export interface EditorItemOptions {
  /**
   * Whether a click, a key or `select` can put it in the Selection. It can still get the Focus. Every edit is made to
   * the Selection, so an Item that is not selectable is never moved, resized, split or removed by input.
   */
  selectable: boolean;
  /** Whether a move can take it to another time or Track. */
  movable: boolean;
  /** Whether a move can take it to another Track. Without it, it moves in time only, while the rest of its group can change Track. */
  trackChangeable: boolean;
  /** Which edges a resize can move. */
  resizable: 'both' | 'start' | 'end' | 'none';
  /** Whether the remove Command can remove it. */
  removable: boolean;
  /** Whether the split Command can cut it into two. */
  splittable: boolean;
}

declare module '@timelined/core' {
  // Adds the options of these Plugins to those of the core.
  interface ItemOptions extends EditorItemOptions {}
}

/** The options of an Item that no level sets: everything is allowed. */
export const defaultItemOptions: Readonly<EditorItemOptions> = {
  selectable: true,
  movable: true,
  trackChangeable: true,
  resizable: 'both',
  removable: true,
  splittable: true,
};

// The options with the defaults, once for each object that the core resolves, which stays the same for an Item until
// its levels change.
const filled = new WeakMap<Partial<ItemOptions>, Readonly<EditorItemOptions>>();

/**
 * The options of an Item that the Plugins of this package read, from all the levels, with `defaultItemOptions` for the
 * ones that no level sets. Throws for an Item that does not exist.
 */
export function itemOptionsOf(
  timeline: Pick<TimelineInstance, 'getPartialItemOptions'>,
  id: string,
): Readonly<EditorItemOptions> {
  const resolved = timeline.getPartialItemOptions(id);
  let options = filled.get(resolved);
  if (!options) {
    options = { ...defaultItemOptions, ...resolved };
    filled.set(resolved, options);
  }
  return options;
}
