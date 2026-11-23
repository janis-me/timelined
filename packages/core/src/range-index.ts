import type { AnyItem } from './records';
import type { RecordsDiff } from './transaction';

/** Finds the Items of a Track that overlap a range of times, without looking at every Item. */
export interface RangeIndex<TItem extends AnyItem> {
  /** Both ends of the range count. The result is in time order, and Items with the same start are in the order of their ids. */
  query(trackId: string | undefined, start: number, end: number): TItem[];
  reset(items: Iterable<TItem>): void;
  /** Follows a diff. `items` is every Item after it, for a diff too large to follow one change at a time. */
  apply(diff: RecordsDiff<TItem>, items: Iterable<TItem>): void;
}

/**
 * The Items of one Track. `sorted` is in time order, and no Item in it is longer than `longest`, so an Item
 * that overlaps a range starts at most `longest` before it, and a binary search finds where to begin.
 * An Item longer than `limit` would make that search useless for all others, so it is kept in `long`,
 * a short list that every query looks through.
 */
interface TrackIndex<TItem> {
  sorted: TItem[];
  long: TItem[];
  longest: number;
  limit: number;
  /** The number of Items when `limit` was set. */
  sizeAtLimit: number;
}

/** A change costs a move of half a Track on average, so from this many changes on a new index is cheaper. */
const MAX_CHANGES_TO_FOLLOW = 256;

/** A Track with fewer Items has no limit: looking through all of them is fast. */
const MIN_SIZE_FOR_LIMIT = 16;

function endOf(item: AnyItem): number {
  return item.start + (item.duration ?? 0);
}

function byTime(a: AnyItem, b: AnyItem): number {
  return a.start - b.start || Number(a.id > b.id) - Number(a.id < b.id);
}

/** The index of the first Item for which `isBefore` is false. It has to be true for a run at the start and false after it. */
function firstNot<TItem>(items: readonly TItem[], isBefore: (item: TItem) => boolean): number {
  let low = 0;
  let high = items.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (isBefore(items[middle] as TItem)) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
}

/** Eight times the duration that nine of ten Items do not exceed. */
function limitFor(items: readonly AnyItem[]): number {
  if (items.length < MIN_SIZE_FOR_LIMIT) {
    return Number.POSITIVE_INFINITY;
  }
  const durations = items.map(item => item.duration ?? 0).sort((a, b) => a - b);
  const common = durations[Math.floor((durations.length - 1) * 0.9)] as number;
  return common > 0 ? common * 8 : Number.POSITIVE_INFINITY;
}

function build<TItem extends AnyItem>(items: readonly TItem[]): TrackIndex<TItem> {
  const limit = limitFor(items);
  const index: TrackIndex<TItem> = { sorted: [], long: [], longest: 0, limit, sizeAtLimit: items.length };
  for (const item of items) {
    const duration = item.duration ?? 0;
    if (duration > limit) {
      index.long.push(item);
    } else {
      index.sorted.push(item);
      index.longest = Math.max(index.longest, duration);
    }
  }
  index.sorted.sort(byTime);
  return index;
}

function insert<TItem extends AnyItem>(index: TrackIndex<TItem>, item: TItem): void {
  const duration = item.duration ?? 0;
  if (duration > index.limit) {
    index.long.push(item);
  } else {
    index.sorted.splice(
      firstNot(index.sorted, other => byTime(other, item) < 0),
      0,
      item,
    );
    index.longest = Math.max(index.longest, duration);
  }
}

function remove<TItem extends AnyItem>(index: TrackIndex<TItem>, item: TItem): void {
  const at = firstNot(index.sorted, other => byTime(other, item) < 0);
  if (index.sorted[at]?.id === item.id) {
    index.sorted.splice(at, 1);
  } else {
    index.long = index.long.filter(other => other.id !== item.id);
  }
}

export function createRangeIndex<TItem extends AnyItem>(): RangeIndex<TItem> {
  let source: Iterable<TItem> = [];
  // Built by the first query, so Items that are replaced as a whole and never queried cost nothing.
  let tracks: Map<string | undefined, TrackIndex<TItem>> | null = null;

  function built(): Map<string | undefined, TrackIndex<TItem>> {
    if (!tracks) {
      const groups = new Map<string | undefined, TItem[]>();
      for (const item of source) {
        const group = groups.get(item.trackId);
        if (group) {
          group.push(item);
        } else {
          groups.set(item.trackId, [item]);
        }
      }
      tracks = new Map([...groups].map(([trackId, items]) => [trackId, build(items)]));
    }
    return tracks;
  }

  function add(indexes: Map<string | undefined, TrackIndex<TItem>>, item: TItem): void {
    const index = indexes.get(item.trackId);
    if (!index) {
      indexes.set(item.trackId, build([item]));
      return;
    }
    insert(index, item);
    const size = index.sorted.length + index.long.length;
    // A Track that grew to twice its size gets a new limit, so the limit follows the Items it has now.
    if (size >= MIN_SIZE_FOR_LIMIT && size >= index.sizeAtLimit * 2) {
      indexes.set(item.trackId, build([...index.sorted, ...index.long]));
    }
  }

  return {
    query(trackId, start, end) {
      const index = built().get(trackId);
      if (!index) {
        return [];
      }
      const { sorted, long, longest } = index;
      const from = firstNot(sorted, item => item.start < start - longest);
      const to = firstNot(sorted, item => item.start <= end);
      const found = sorted.slice(from, to).filter(item => endOf(item) >= start);
      const foundLong = long.filter(item => item.start <= end && endOf(item) >= start);
      return foundLong.length > 0 ? [...found, ...foundLong].sort(byTime) : found;
    },

    reset(items) {
      source = items;
      tracks = null;
    },

    apply(diff, items) {
      const removed = Object.values(diff.removed);
      const updated = Object.values(diff.updated);
      const added = Object.values(diff.added);
      if (removed.length + updated.length + added.length > MAX_CHANGES_TO_FOLLOW) {
        source = items;
        tracks = null;
        return;
      }
      const indexes = built();
      for (const item of removed) {
        const index = indexes.get(item.trackId);
        if (index) {
          remove(index, item);
        }
      }
      for (const [from, to] of updated) {
        const index = indexes.get(from.trackId);
        if (index) {
          remove(index, from);
        }
        add(indexes, to);
      }
      for (const item of added) {
        add(indexes, item);
      }
    },
  };
}
