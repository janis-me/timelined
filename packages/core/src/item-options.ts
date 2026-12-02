import type { AnyItem, AnyTrack } from './records';

/**
 * The options of an Item, by name. The core has none: a package adds its own by declaration merging, as
 * `@timelined/presets` adds `selectable`, `movable` and the others, and reads them with its defaults.
 *
 * ```ts
 * declare module '@timelined/core' {
 *   interface ItemOptions {
 *     locked: boolean;
 *   }
 * }
 * ```
 */
// biome-ignore lint/suspicious/noEmptyInterface: packages add their options to it by declaration merging.
export interface ItemOptions {}

/** Options of one level. An undefined option falls back to the next level. */
export type PartialItemOptions = { [Key in keyof ItemOptions]?: ItemOptions[Key] | undefined };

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
 * from the inside out, and the Timeline. An undefined value falls back to the next level. An option that no level sets
 * is left out.
 */
export function resolveItemOptions<TItem extends AnyItem>(
  item: TItem,
  tracks: ReadonlyMap<string, AnyTrack>,
  timelineOptions: PartialItemOptions | undefined,
  itemTypes: Readonly<Record<string, ItemTypeDef<TItem>>> | undefined,
): Partial<ItemOptions> {
  const levels: (PartialItemOptions | undefined)[] = [item.options, itemTypeOf(item, itemTypes)?.options];
  // A set of visited Tracks, so a cycle of parents cannot loop forever.
  const visited = new Set<string>();
  for (let id = item.trackId; id !== undefined && !visited.has(id); id = tracks.get(id)?.parentId) {
    visited.add(id);
    levels.push(tracks.get(id)?.itemOptions);
  }
  levels.push(timelineOptions);
  const resolved: Record<string, unknown> = {};
  for (const level of levels) {
    for (const [key, value] of Object.entries(level ?? {})) {
      if (value !== undefined && !(key in resolved)) {
        resolved[key] = value;
      }
    }
  }
  // The cast: each value comes from a level of the same type.
  return resolved as Partial<ItemOptions>;
}
