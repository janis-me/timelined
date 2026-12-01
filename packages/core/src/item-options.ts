import type { AnyItem, AnyTrack } from './records';

/** What may happen to an Item. */
export interface ItemOptions {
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

/** Options of one level. An undefined option falls back to the next level. */
export type PartialItemOptions = { [Key in keyof ItemOptions]?: ItemOptions[Key] | undefined };

/** The options of an Item that no level sets: everything is allowed. */
export const defaultItemOptions: Readonly<ItemOptions> = {
  selectable: true,
  movable: true,
  trackChangeable: true,
  resizable: 'both',
  removable: true,
  splittable: true,
};

/** What all Items of one type share, by the name in `item.type`. */
export interface ItemTypeDef<TItem extends AnyItem = AnyItem> {
  /** The options of the type. They win over the Track and the Timeline, and lose to the options of an Item. */
  options?: PartialItemOptions;
  /**
   * Changes the two parts of a split, for data of the type such as where the media of the right part starts. It gets
   * the Item before the split and returns a patch for each part. The id, the Track and the times stay the core's.
   */
  onSplit?(item: TItem, at: number): [ItemPatch<TItem>, ItemPatch<TItem>];
}

/** The fields of an Item that `onSplit` may change. */
export type ItemPatch<TItem extends AnyItem> = Partial<Omit<TItem, 'id' | 'trackId' | 'start' | 'duration'>>;

/** The type of an Item, "default" for an Item without one. */
export function itemTypeOf<TItem extends AnyItem>(
  item: TItem,
  itemTypes: Readonly<Record<string, ItemTypeDef<TItem>>> | undefined,
): ItemTypeDef<TItem> | undefined {
  return itemTypes?.[item.type ?? 'default'];
}

/**
 * The options of an Item, where the most specific level wins: the Item, its type, its Track and every Track above it
 * from the inside out, the Timeline, and at last `defaultItemOptions`. An undefined value falls back to the next level.
 */
export function resolveItemOptions<TItem extends AnyItem>(
  item: TItem,
  tracks: ReadonlyMap<string, AnyTrack>,
  timelineOptions: PartialItemOptions | undefined,
  itemTypes: Readonly<Record<string, ItemTypeDef<TItem>>> | undefined,
): ItemOptions {
  const levels: (PartialItemOptions | undefined)[] = [item.options, itemTypeOf(item, itemTypes)?.options];
  // A set of visited Tracks, so a cycle of parents cannot loop forever.
  const visited = new Set<string>();
  for (let id = item.trackId; id !== undefined && !visited.has(id); id = tracks.get(id)?.parentId) {
    visited.add(id);
    levels.push(tracks.get(id)?.itemOptions);
  }
  levels.push(timelineOptions);
  const pick = <Key extends keyof ItemOptions>(key: Key): ItemOptions[Key] =>
    levels.find(level => level?.[key] !== undefined)?.[key] ?? defaultItemOptions[key];
  return {
    selectable: pick('selectable'),
    movable: pick('movable'),
    trackChangeable: pick('trackChangeable'),
    resizable: pick('resizable'),
    removable: pick('removable'),
    splittable: pick('splittable'),
  };
}
