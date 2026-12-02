import { type AnyItem, endOf, type TimelineInstance, type TransactionWriter } from '@timelined/core';

/** The fields of an Item that `onSplit` may change. */
export type ItemPatch<TItem extends AnyItem> = Partial<Omit<TItem, 'id' | 'trackId' | 'start' | 'duration'>>;

declare module '@timelined/core' {
  interface ItemTypeDef<_TItem extends AnyItem = AnyItem> {
    /**
     * Changes the two parts of a split, for data of the type such as where the media of the right part starts. It gets
     * the Item before the split and returns a patch for each part. The id, the Track and the times stay those of
     * `splitItem`.
     */
    onSplit?(item: _TItem, at: number): [ItemPatch<_TItem>, ItemPatch<_TItem>];
  }
}

/** Whether a time is inside a Span, and not on one of its edges, so a split there leaves two parts. */
export const isInside = (item: AnyItem, time: number): boolean =>
  item.duration !== undefined && item.start < time && time < endOf(item);

/**
 * Cuts an Item into two at `at` in a Transaction, as the split Command does: the left part keeps the id, the right part
 * gets one from `tx.newItemId`, and `onSplit` of its type changes both. Returns the id of the right part, or `null`
 * when `at` is not inside the Item. The Constraints do not run. Throws when the id of the right part is taken, and
 * then leaves the Item as it was.
 */
export function splitItem<TItem extends AnyItem>(
  timeline: TimelineInstance<TItem>,
  tx: TransactionWriter<TItem>,
  id: string,
  at: number,
): string | null {
  const item = tx.getItem(id);
  if (!(item && isInside(item, at))) {
    return null;
  }
  const end = endOf(item);
  const type = timeline.state.config.get().itemTypes[item.type ?? 'default'];
  const [left, right] = type?.onSplit?.(item, at) ?? [{}, {}];
  const rightId = tx.newItemId(item);
  // The add first: it throws for a taken id, and then the Item is not shortened.
  tx.addItem({ ...item, ...right, id: rightId, start: at, duration: end - at });
  // The cast: a patch of the type and the duration, which every Item has.
  tx.updateItem(id, { ...left, duration: at - item.start } as Partial<Omit<TItem, 'id'>>);
  return rightId;
}
