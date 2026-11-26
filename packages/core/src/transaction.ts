import { checkItem } from './check';
import { TimelinedError } from './errors';
import { checkTrackOrder, type OrderKey, orderAfter } from './order';
import type { AnyItem, AnyTrack } from './records';

/** The changes to one kind of record. A record that ends up as it started is in none of the three. */
export interface RecordsDiff<TRecord> {
  added: Record<string, TRecord>;
  updated: Record<string, [from: TRecord, to: TRecord]>;
  removed: Record<string, TRecord>;
}

/**
 * Where a Transaction came from: input through a View, code, the undo and redo of a history package, or another copy of
 * the document, such as a collaborator's.
 */
export type TransactionSource = 'user' | 'api' | 'history' | 'remote';

/**
 * Data of the app or a package about a Transaction. The core does not read it. A package declares the fields it reads
 * on this interface, as the history package declares `history`, so a wrong value is a type error.
 */
export interface TransactionData {
  [key: string]: unknown;
}

/** What `transact` can say about a Transaction. */
export interface TransactionMeta {
  /**
   * `api` without it, or the source of the Command that runs `transact`: `user` when it runs with a View. A `transact`
   * after an `await` in a Command no longer runs inside it.
   */
  source?: TransactionSource | undefined;
  /** The name of the change, such as the Command that made it. The name of the Command that runs `transact` without it. */
  command?: string | undefined;
  meta?: TransactionData | undefined;
}

/** One committed change of the document. */
export interface Transaction<TItem extends AnyItem = AnyItem> {
  id: string;
  source: TransactionSource;
  command?: string;
  meta?: TransactionData;
  items: RecordsDiff<TItem>;
  tracks: RecordsDiff<AnyTrack>;
}

/** What the function of `transact` and a `beforeCommit` hook write with. */
export interface TransactionWriter<TItem extends AnyItem = AnyItem> {
  /** Ends the Transaction without a change: `transact` returns `null`, and nothing is emitted. */
  abort(): void;
  /** What changed since the start of the Transaction, squashed, as the committed Transaction will have it. */
  diff(): Pick<Transaction<TItem>, 'items' | 'tracks'>;
  /** An Item as the Transaction has it so far. */
  getItem(id: string): TItem | undefined;
  /** A Track as the Transaction has it so far. */
  getTrack(id: string): AnyTrack | undefined;
  /** The Items of a Track that overlap a range of times, as the Transaction has them so far, in time order. */
  queryRange(trackId: string | undefined, start: number, end: number): TItem[];
  /**
   * Cuts an Item into two at `at`, as the split Command does: the left part keeps the id, the right part gets one from
   * `createId`, and `onSplit` of its type changes both. Returns the id of the right part, or `null` when `at` is not
   * inside the Item. The Constraints do not run. A `createId` that gives the same id twice makes a second split throw.
   */
  splitItem(id: string, at: number): string | null;
  addItem(item: TItem): void;
  updateItem(id: string, patch: Partial<Omit<TItem, 'id'>>): void;
  /** Sets the whole Item: replaces the one with its id, which keeps its place in the order, or adds it. */
  putItem(item: TItem): void;
  removeItem(id: string): void;
  addTrack(track: AnyTrack): void;
  updateTrack(id: string, patch: Partial<Omit<AnyTrack, 'id'>>): void;
  /** Sets the whole Track: replaces the one with its id, which keeps its place in the order, or adds it. */
  putTrack(track: AnyTrack): void;
  /** Also removes the Items of the Track and every Track below it. */
  removeTrack(id: string): void;
}

export interface DraftResult<TItem extends AnyItem> {
  /** The same map as before when no Item changed. */
  items: ReadonlyMap<string, TItem>;
  /** The same map as before when no Track changed. */
  tracks: ReadonlyMap<string, AnyTrack>;
  transaction: Pick<Transaction<TItem>, 'items' | 'tracks'>;
}

export interface Draft<TItem extends AnyItem> {
  writer: TransactionWriter<TItem>;
  /** Starts a round of hooks. `roundChanged` then says whether a record differs from how the round found it. */
  startRound(): void;
  roundChanged(): boolean;
  aborted(): boolean;
  /** `null` when nothing changed, or when the Transaction was aborted. */
  finish(): DraftResult<TItem> | null;
}

function sameRecord(a: object, b: object): boolean {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      key => Object.hasOwn(b, key) && (a as Record<string, unknown>)[key] === (b as Record<string, unknown>)[key],
    )
  );
}

// Without a prototype, so an id such as `__proto__` or `constructor` is a key like any other.
function byId<TValue>(): Record<string, TValue> {
  return Object.create(null) as Record<string, TValue>;
}

/** The changes to one kind of record, collected against `base`. */
function createRecords<TRecord extends { id: string }>(base: ReadonlyMap<string, TRecord>, name: 'Item' | 'Track') {
  const next = new Map(base);
  const touched = new Set<string>();

  return {
    next,
    touched,
    /** The records as a round found them, for the ids written in the round. */
    roundStart: null as Map<string, TRecord | undefined> | null,
    /** Keeps the record before the first write of a round. */
    noteWrite(id: string): void {
      if (this.roundStart && !this.roundStart.has(id)) {
        this.roundStart.set(id, next.get(id));
      }
    },
    roundChanged(): boolean {
      for (const [id, before] of this.roundStart ?? []) {
        const after = next.get(id);
        if (before === undefined ? after !== undefined : after === undefined || !sameRecord(before, after)) {
          return true;
        }
      }
      return false;
    },
    /** The ids that were removed at some point, whether or not they existed before. */
    removedIds: new Set<string>(),
    add(record: TRecord): void {
      if (next.has(record.id)) {
        throw new TimelinedError('duplicate-id', `The id "${record.id}" is already used by another ${name}.`);
      }
      this.noteWrite(record.id);
      next.set(record.id, record);
      touched.add(record.id);
    },
    update(id: string, patch: Partial<Omit<TRecord, 'id'>>): void {
      const current = next.get(id);
      if (!current) {
        throw new TimelinedError(
          name === 'Item' ? 'unknown-item' : 'unknown-track',
          `The ${name} "${id}" does not exist.`,
        );
      }
      const updated = { ...current, ...patch };
      if (!sameRecord(current, updated)) {
        this.noteWrite(id);
        next.set(id, updated);
        touched.add(id);
      }
    },
    put(record: TRecord): void {
      const current = next.get(record.id);
      if (!(current && sameRecord(current, record))) {
        this.noteWrite(record.id);
        next.set(record.id, record);
        touched.add(record.id);
      }
    },
    remove(id: string): void {
      if (next.has(id)) {
        this.noteWrite(id);
        next.delete(id);
        touched.add(id);
        this.removedIds.add(id);
      }
    },
    /** The diff against `base`, and the next records: `base` itself when the diff is empty. */
    result(): { records: ReadonlyMap<string, TRecord>; diff: RecordsDiff<TRecord>; changed: boolean } {
      const diff: RecordsDiff<TRecord> = { added: byId(), updated: byId(), removed: byId() };
      let changed = false;
      for (const id of touched) {
        const from = base.get(id);
        const to = next.get(id);
        if (from && to && sameRecord(from, to)) {
          // An unchanged record keeps its object, so nothing that holds it updates.
          next.set(id, from);
          continue;
        }
        if (from && to) {
          diff.updated[id] = [from, to];
        } else if (to) {
          diff.added[id] = to;
        } else if (from) {
          diff.removed[id] = from;
        } else {
          continue;
        }
        changed = true;
      }
      return { records: changed ? next : base, diff, changed };
    },
  };
}

/** What a draft needs from its Timeline: the Items of a Track as they were, and how to cut one. */
export interface DraftContext<TItem extends AnyItem> {
  queryBase(trackId: string | undefined, start: number, end: number): TItem[];
  /** The two parts of a split, before `at` and from `at` on. */
  splitParts(item: TItem, at: number): [left: Partial<Omit<TItem, 'id'>>, right: TItem];
}

export function createDraft<TItem extends AnyItem>(
  baseItems: ReadonlyMap<string, TItem>,
  baseTracks: ReadonlyMap<string, AnyTrack>,
  context: DraftContext<TItem>,
): Draft<TItem> {
  const items = createRecords(baseItems, 'Item');
  const tracks = createRecords(baseTracks, 'Track');
  let aborted = false;

  // A key after the last of the siblings, so the Track keeps its place through an undo. A sibling without a key sorts
  // after every key, so a key would put the Track above it: then the Track goes without one, last as it came.
  function orderLast(parentId: string | undefined, id: string): OrderKey | undefined {
    const keys = [...tracks.next.values()]
      .filter(track => track.parentId === parentId && track.id !== id)
      .map(track => track.order);
    return keys.includes(undefined) ? undefined : orderAfter(keys);
  }

  // A record that points at a removed Track is removed too. It runs last, so the writer can move records away first.
  function cascade(): void {
    const removed = new Set([...tracks.removedIds].filter(id => !tracks.next.has(id)));
    for (let found = true; found; ) {
      found = false;
      for (const track of tracks.next.values()) {
        if (track.parentId !== undefined && removed.has(track.parentId)) {
          tracks.remove(track.id);
          removed.add(track.id);
          found = true;
        }
      }
    }
    for (const item of items.next.values()) {
      if (item.trackId !== undefined && removed.has(item.trackId)) {
        items.remove(item.id);
      }
    }
  }

  return {
    writer: {
      addItem: record => {
        checkItem(record);
        items.add(record);
      },
      updateItem: (id, patch) => {
        const current = items.next.get(id);
        // Before the update, so a writer that catches the error does not commit the invalid Item.
        if (current) {
          checkItem({ ...current, ...patch });
        }
        items.update(id, patch);
      },
      putItem: record => {
        checkItem(record);
        items.put(record);
      },
      removeItem: id => items.remove(id),
      addTrack: record => {
        checkTrackOrder(record);
        const order = record.order ?? orderLast(record.parentId, record.id);
        tracks.add(order === undefined ? record : { ...record, order });
      },
      updateTrack: (id, patch) => {
        checkTrackOrder(patch);
        const current = tracks.next.get(id);
        // A Track that moves to another parent goes after its new siblings, unless the patch says where.
        const moves = current && Object.hasOwn(patch, 'parentId') && patch.parentId !== current.parentId;
        if (!moves || Object.hasOwn(patch, 'order')) {
          tracks.update(id, patch);
          return;
        }
        const { order: _old, ...moved } = { ...current, ...patch };
        const order = orderLast(moved.parentId, id);
        tracks.put(order === undefined ? moved : { ...moved, order });
      },
      putTrack: record => {
        checkTrackOrder(record);
        tracks.put(record);
      },
      removeTrack: id => tracks.remove(id),
      abort: () => {
        aborted = true;
      },
      diff: () => ({ items: items.result().diff, tracks: tracks.result().diff }),
      getItem: id => items.next.get(id),
      getTrack: id => tracks.next.get(id),
      queryRange(trackId, start, end) {
        const overlaps = (item: TItem) =>
          item.trackId === trackId && item.start <= end && item.start + (item.duration ?? 0) >= start;
        const found = new Map<string, TItem>();
        // The records as they were, with the ones the Transaction changed as they are now, and the ones it added.
        for (const record of context.queryBase(trackId, start, end)) {
          const now = items.next.get(record.id);
          if (now && overlaps(now)) {
            found.set(now.id, now);
          }
        }
        for (const id of items.touched) {
          const now = items.next.get(id);
          if (now && overlaps(now)) {
            found.set(id, now);
          } else {
            found.delete(id);
          }
        }
        return [...found.values()].sort((a, b) => a.start - b.start || Number(a.id > b.id) - Number(a.id < b.id));
      },
      splitItem(id, at) {
        const item = items.next.get(id);
        if (!(item?.duration !== undefined && item.start < at && at < item.start + item.duration)) {
          return null;
        }
        const [left, right] = context.splitParts(item, at);
        checkItem({ ...item, ...left });
        checkItem(right);
        items.update(id, left);
        items.add(right);
        return right.id;
      },
    },
    startRound: () => {
      items.roundStart = new Map();
      tracks.roundStart = new Map();
    },
    roundChanged: () => items.roundChanged() || tracks.roundChanged(),
    aborted: () => aborted,

    finish() {
      if (aborted) {
        return null;
      }
      cascade();
      const nextItems = items.result();
      const nextTracks = tracks.result();
      return nextItems.changed || nextTracks.changed
        ? {
            items: nextItems.records,
            tracks: nextTracks.records,
            transaction: { items: nextItems.diff, tracks: nextTracks.diff },
          }
        : null;
    },
  };
}
