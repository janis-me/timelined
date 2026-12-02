import {
  type AnyItem,
  type BeforeCommitContext,
  endOf,
  type Plugin,
  type TimelineInstance,
  type TransactionWriter,
} from '@timelined/core';
import { type EditorItemOptions, itemOptionsOf } from './item-options';
import { splitItem } from './split';

/** Writes new times into an Item. */
function setTimes<TItem extends AnyItem>(
  tx: TransactionWriter<TItem>,
  id: string,
  times: Partial<Pick<AnyItem, 'start' | 'duration'>>,
): void {
  // The cast: a patch of the times, which every Item has.
  tx.updateItem(id, times as Partial<Omit<TItem, 'id'>>);
}

/** Cuts the part of an Item from `start` to `end` out of it, as far as its options allow. */
function cut<TItem extends AnyItem>(
  timeline: TimelineInstance<TItem>,
  tx: TransactionWriter<TItem>,
  item: TItem,
  start: number,
  end: number,
  options: EditorItemOptions,
): void {
  const before = item.start < start;
  const after = endOf(item) > end;
  const trimEnd = options.resizable === 'both' || options.resizable === 'end';
  const trimStart = options.resizable === 'both' || options.resizable === 'start';
  if (before && after) {
    // The right part starts where the cut ends, and the left part is trimmed to where it starts.
    if (options.splittable && splitItem(timeline, tx, item.id, end)) {
      setTimes(tx, item.id, { duration: start - item.start });
    }
  } else if (before) {
    if (trimEnd) {
      setTimes(tx, item.id, { duration: start - item.start });
    }
  } else if (after) {
    if (trimStart) {
      setTimes(tx, item.id, { start: end, duration: endOf(item) - end });
    }
  } else if (options.removable) {
    tx.removeItem(item.id);
  }
}

/**
 * A Plugin named `overwrite` whose `beforeCommit` hook lets an edited Item cut the Items it covers on its Track, in
 * the same Transaction, as the overwrite of a video editor does: an Item it covers whole is removed, one it covers in
 * part is trimmed, and one it lands inside is split around it. An Item whose options do not allow the cut stays as it
 * is. Only Spans that the edit added or changed cut, and Points neither cut nor are cut. The Preview of a drag shows
 * the cut.
 *
 * ```ts
 * const stop = timeline.use(overwritePlugin());
 * ```
 */
export function overwritePlugin<TItem extends AnyItem = AnyItem>(): Plugin<TItem> {
  return { name: 'overwrite', beforeCommit: overwriteCovered };
}

function overwriteCovered<TItem extends AnyItem>(
  tx: TransactionWriter<TItem>,
  { edit, timeline }: BeforeCommitContext<TItem>,
): void {
  const edited = [...Object.values(edit.items.added), ...Object.values(edit.items.updated).map(([, to]) => to)];
  const ids = new Set(edited.map(item => item.id));
  for (const { id } of edited) {
    const cutter = tx.getItem(id);
    // A Span of no duration covers no time, so it cuts nothing.
    if (!cutter?.duration) {
      continue;
    }
    const start = cutter.start;
    const end = endOf(cutter);
    // Edges that only touch are no overlap. Items of the same edit keep their overlaps with each other.
    const covered = tx
      .queryRange(cutter.trackId, start, end)
      .filter(other => !ids.has(other.id) && Boolean(other.duration) && other.start < end && endOf(other) > start);
    for (const other of covered) {
      // The options are known for Items that are committed. A part that this Transaction added stays as it is.
      if (timeline.getItem(other.id)) {
        cut(timeline, tx, other, start, end, itemOptionsOf(timeline, other.id));
      }
    }
  }
}
