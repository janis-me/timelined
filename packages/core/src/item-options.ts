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

/**
 * What all Items of one type share, by the name in `item.type`. A package adds fields to it by declaration merging,
 * as `@timelined/presets` adds `onSplit`. `_TItem` is the type of the Items, for those fields: the core has none.
 */
export interface ItemTypeDef<_TItem extends AnyItem = AnyItem> {
  /** The options of the type. They win over the Track and the Timeline, and lose to the options of an Item. */
  options?: PartialItemOptions;
}

/** The type of an Item, "default" for an Item without one. */
function itemTypeOf<TItem extends AnyItem>(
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
