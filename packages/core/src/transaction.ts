import { checkItem } from './check';
import { TimelinedError } from './errors';
import { checkTrackOrder, type OrderKey, orderAfter } from './order';
import { type AnyItem, type AnyTrack, byTime, type Selection, touches } from './records';

/** The changes to one kind of record. A record that ends up as it started is in none of the three. */
export interface RecordsDiff<TRecord> {
  added: Record<string, TRecord>;
  updated: Record<string, [from: TRecord, to: TRecord]>;
  removed: Record<string, TRecord>;
}

/** Whether a diff has no entry. */
export function isEmptyDiff(diff: RecordsDiff<unknown>): boolean {
  return (
    Object.keys(diff.added).length === 0 &&
    Object.keys(diff.updated).length === 0 &&
    Object.keys(diff.removed).length === 0
  );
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
   * after an `await` in a Command runs outside the Command.
   */
  source?: TransactionSource | undefined;
  /** The name of the change, such as the Command that made it. The name of the Command that runs `transact` without it. */
  command?: string | undefined;
  /** Data of the app or a package about the Transaction. */
  meta?: TransactionData | undefined;
}

/** One committed change of the document. */
export interface Transaction<TItem extends AnyItem = AnyItem> {
  /** From `createId` of the Timeline, or else a random UUID. */
  id: string;
  /** Where the Transaction came from. */
  source: TransactionSource;
  /** The name of the change, such as the Command that made it. */
  command?: string;
  /** Data of the app or a package about the Transaction, from `TransactionMeta.meta`. */
  meta?: TransactionData;
  /** The changes to the Items. */
  items: RecordsDiff<TItem>;
  /** The changes to the Tracks. */
  tracks: RecordsDiff<AnyTrack>;
  /**
   * The Selection before the Transaction, and after it: with what `tx.setSelection` set, and without the Items that
   * it removed. With controlled Items those go only when the owner passes the Items back, so `after` can still have
   * them. A history restores `before` on an undo.
   */
  selection: { before: Selection; after: Selection };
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
  /** Adds an Item. Throws for an id that another Item has. */
  addItem(item: TItem): void;
  /** Changes the fields of the patch on an Item. Throws for an Item that does not exist. */
  updateItem(id: string, patch: Partial<Omit<TItem, 'id'>>): void;
  /** Sets the whole Item: replaces the one with its id, which keeps its place in the order, or adds it. */
  putItem(item: TItem): void;
  /** Removes an Item, if it exists. */
  removeItem(id: string): void;
  /**
   * Adds a Track. Throws for an id that another Track has. A Track without an order key gets one after its siblings,
   * unless a sibling has none.
   */
  addTrack(track: AnyTrack): void;
  /**
   * Changes the fields of the patch on a Track. Throws for a Track that does not exist. A Track that moves to another
   * parent goes after its new siblings, unless the patch sets `order`.
   */
  updateTrack(id: string, patch: Partial<Omit<AnyTrack, 'id'>>): void;
  /** Sets the whole Track: replaces the one with its id, which keeps its place in the order, or adds it. */
  putTrack(track: AnyTrack): void;
  /** Also removes the Items of the Track and every Track below it. */
  removeTrack(id: string): void;
  /**
   * Sets the Selection when the Transaction commits, together with its records, so a change can select what it made,
   * such as the part of a split or the Items of a paste. Without a change of a record it sets the Selection alone:
   * `transact` returns `null` and emits no Transaction. It does nothing in the draft of a Preview.
   */
  setSelection(selection: Selection): void;
}

interface DraftResult<TItem extends AnyItem> {
  /** The same map as before when no Item changed. */
  items: ReadonlyMap<string, TItem>;
  /** The same map as before when no Track changed. */
  tracks: ReadonlyMap<string, AnyTrack>;
  transaction: Pick<Transaction<TItem>, 'items' | 'tracks'>;
}

/** The changes of a running Transaction, before it commits. */
export interface Draft<TItem extends AnyItem> {
  /** What the function of `transact` and the hooks write with. */
  writer: TransactionWriter<TItem>;
  /** Starts a round of hooks. `roundChanged` then says whether a record differs from how the round found it. */
  startRound(): void;
  roundChanged(): boolean;
  /** Whether the writer aborted the Transaction. */
  aborted(): boolean;
  /** What `setSelection` set last, or `null`. */
  selection(): Selection | null;
  /** `null` when nothing changed, or when the Transaction was aborted. */
  finish(): DraftResult<TItem> | null;
  /** The diff that `finish` would commit, without the next maps, which take a copy. `null` when it was aborted. */
  finishDiff(): Pick<Transaction<TItem>, 'items' | 'tracks'> | null;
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

/**
 * The changes to one kind of record, collected against `base`. Only the changed records are held, so a draft that
 * changes a few records costs as much with many as with few. The whole map is copied once, when it is committed.
 */
function createRecords<TRecord extends { id: string }>(base: ReadonlyMap<string, TRecord>, name: 'Item' | 'Track') {
  // The record of each id that was written, or `undefined` when it is removed.
  const changes = new Map<string, TRecord | undefined>();
  const get = (id: string): TRecord | undefined => (changes.has(id) ? changes.get(id) : base.get(id));
  const set = (id: string, record: TRecord | undefined): void => {
    records.noteWrite(id);
    changes.set(id, record);
  };

  const records = {
    get,
    has: (id: string): boolean => get(id) !== undefined,
    /** The ids that were written. */
    touched: (): IterableIterator<string> => changes.keys(),
    /** Every record, in the order of `base`, then the added ones. Reads all of `base`. */
    *values(): Generator<TRecord> {
      for (const [id, record] of base) {
        const now = changes.has(id) ? changes.get(id) : record;
        if (now) {
          yield now;
        }
      }
      for (const [id, record] of changes) {
        if (record && !base.has(id)) {
          yield record;
        }
      }
    },
    /** The records as a round found them, for the ids written in the round. */
    roundStart: null as Map<string, TRecord | undefined> | null,
    /** Keeps the record before the first write of a round. */
    noteWrite(id: string): void {
      if (this.roundStart && !this.roundStart.has(id)) {
        this.roundStart.set(id, get(id));
      }
    },
    roundChanged(): boolean {
      for (const [id, before] of this.roundStart ?? []) {
        const after = get(id);
        if (before === undefined ? after !== undefined : after === undefined || !sameRecord(before, after)) {
          return true;
        }
      }
      return false;
    },
    /** The ids that were removed at some point, whether or not they existed before. */
    removedIds: new Set<string>(),
    add(record: TRecord): void {
      if (get(record.id)) {
        throw new TimelinedError('duplicate-id', `The id "${record.id}" is already used by another ${name}.`);
      }
      set(record.id, record);
    },
    update(id: string, patch: Partial<Omit<TRecord, 'id'>>): void {
      const current = get(id);
      if (!current) {
        throw new TimelinedError(
          name === 'Item' ? 'unknown-item' : 'unknown-track',
          `The ${name} "${id}" does not exist.`,
        );
      }
      const updated = { ...current, ...patch };
      if (!sameRecord(current, updated)) {
        set(id, updated);
      }
    },
    put(record: TRecord): void {
      const current = get(record.id);
      if (!(current && sameRecord(current, record))) {
        set(record.id, record);
      }
    },
    remove(id: string): void {
      if (get(id)) {
        set(id, undefined);
        this.removedIds.add(id);
      }
    },
    /** The diff against `base`. An unchanged record keeps its object, so nothing that holds it updates. */
    diff(): RecordsDiff<TRecord> {
      const diff: RecordsDiff<TRecord> = { added: byId(), updated: byId(), removed: byId() };
      for (const [id, to] of changes) {
        const from = base.get(id);
        if (from && to) {
          if (!sameRecord(from, to)) {
            diff.updated[id] = [from, to];
          }
        } else if (to) {
          diff.added[id] = to;
        } else if (from) {
          diff.removed[id] = from;
        }
      }
      return diff;
    },
    /** The next records: `base` itself when the diff is empty. A record that is put back keeps its place. */
    result(): { records: ReadonlyMap<string, TRecord>; diff: RecordsDiff<TRecord>; changed: boolean } {
      const diff = this.diff();
      const changed = !isEmptyDiff(diff);
      if (!changed) {
        return { records: base, diff, changed };
      }
      const next = new Map(base);
      for (const [id, to] of changes) {
        const from = base.get(id);
        if (!to) {
          next.delete(id);
        } else {
          next.set(id, from && sameRecord(from, to) ? from : to);
        }
      }
      return { records: next, diff, changed };
    },
  };
  return records;
}

/** What a draft needs from its Timeline: the Items of a Track as they were, and how to cut one. */
export interface DraftContext<TItem extends AnyItem> {
  /** The Items of a Track that overlap a range of times in the records that the draft starts from. */
  queryBase(trackId: string | undefined, start: number, end: number): TItem[];
  /** The two parts of a split, before `at` and from `at` on. */
  splitParts(item: TItem, at: number): [left: Partial<Omit<TItem, 'id'>>, right: TItem];
}

/** A draft that collects changes against the Items and Tracks it starts from, and leaves them as they are. */
export function createDraft<TItem extends AnyItem>(
  baseItems: ReadonlyMap<string, TItem>,
  baseTracks: ReadonlyMap<string, AnyTrack>,
  context: DraftContext<TItem>,
): Draft<TItem> {
  const items = createRecords(baseItems, 'Item');
  const tracks = createRecords(baseTracks, 'Track');
  let aborted = false;
  let nextSelection: Selection | null = null;

  // A key after the last of the siblings, so the Track keeps its place through an undo. A sibling without a key sorts
  // after every key, so a key would put the Track above it: then the Track goes without one, last as it came.
  function orderLast(parentId: string | undefined, id: string): OrderKey | undefined {
    const keys = [...tracks.values()]
      .filter(track => track.parentId === parentId && track.id !== id)
      .map(track => track.order);
    return keys.includes(undefined) ? undefined : orderAfter(keys);
  }

  // A record that points at a removed Track is removed too. It runs last, so the writer can move records away first.
  function cascade(): void {
    const removed = new Set([...tracks.removedIds].filter(id => !tracks.has(id)));
    if (removed.size === 0) {
      return;
    }
    for (let found = true; found; ) {
      found = false;
      for (const track of [...tracks.values()]) {
        if (track.parentId !== undefined && removed.has(track.parentId)) {
          tracks.remove(track.id);
          removed.add(track.id);
          found = true;
        }
      }
    }
    for (const item of [...items.values()]) {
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
        const current = items.get(id);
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
        const current = tracks.get(id);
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
      setSelection: selection => {
        nextSelection = selection;
      },
      abort: () => {
        aborted = true;
      },
      diff: () => ({ items: items.diff(), tracks: tracks.diff() }),
      getItem: id => items.get(id),
      getTrack: id => tracks.get(id),
      queryRange(trackId, start, end) {
        const found = new Map<string, TItem>();
        // The records as they were, with the ones the Transaction changed as they are now, and the ones it added.
        for (const record of context.queryBase(trackId, start, end)) {
          const now = items.get(record.id);
          if (now && touches(now, trackId, start, end)) {
            found.set(now.id, now);
          }
        }
        for (const id of items.touched()) {
          const now = items.get(id);
          if (now && touches(now, trackId, start, end)) {
            found.set(id, now);
          } else {
            found.delete(id);
          }
        }
        return [...found.values()].sort(byTime);
      },
      splitItem(id, at) {
        const item = items.get(id);
        if (!(item?.duration !== undefined && item.start < at && at < item.start + item.duration)) {
          return null;
        }
        const [left, right] = context.splitParts(item, at);
        checkItem({ ...item, ...left });
        checkItem(right);
        // The add first: it throws for a taken id, and then the Item is not shortened.
        items.add(right);
        items.update(id, left);
        return right.id;
      },
    },
    startRound: () => {
      items.roundStart = new Map();
      tracks.roundStart = new Map();
    },
    roundChanged: () => items.roundChanged() || tracks.roundChanged(),
    aborted: () => aborted,
    selection: () => nextSelection,

    finishDiff() {
      if (aborted) {
        return null;
      }
      cascade();
      return { items: items.diff(), tracks: tracks.diff() };
    },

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
