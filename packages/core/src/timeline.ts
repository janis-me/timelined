import { checkFinite, checkItem } from './check';
import { type Clock, createClock } from './clock';
import { createRangeIndex } from './range-index';
import { atom, batch, computed, type Readable } from './reactive';
import type { AnyItem, AnyTrack, Selection, TrackRow } from './records';
import { milliseconds, type TimeModel } from './time-model';
import {
  createDraft,
  type Draft,
  type DraftResult,
  type RecordsDiff,
  type Transaction,
  type TransactionWriter,
} from './transaction';

/** The argument of each Command, by name. `undefined` means the Command takes none. */
export interface Commands {
  select: { ids: readonly string[] };
  clearSelection: undefined;
  /** Moves the Clock to a time, in the unit of the TimeModel. */
  seek: { time: number };
  play: undefined;
  pause: undefined;
  togglePlay: undefined;
}

export type CommandFunctions = {
  [TName in keyof Commands]: Commands[TName] extends undefined ? () => void : (args: Commands[TName]) => void;
};

/**
 * Items and Tracks are controlled when `items` or `tracks` is given: a Transaction then changes nothing itself.
 * It is reported to the change callback, and the owner passes the next value back with `setOptions`.
 * With only a default value, a Transaction changes the value and the change callback is still called.
 *
 * A Transaction is computed from the value the owner last passed. An owner that may get two Transactions
 * before it passes a value back applies each Transaction's diff to its own value, and does not store the reported one.
 *
 * `undefined` means the same as a missing option.
 */
export interface TimelineOptions<TItem extends AnyItem = AnyItem> {
  /** An Item that did not change should stay the same object from one array to the next: only the others are looked at again. */
  items?: readonly TItem[] | undefined;
  defaultItems?: readonly TItem[] | undefined;
  onItemsChange?(items: TItem[], transaction: Transaction<TItem>): void;
  tracks?: readonly AnyTrack[] | undefined;
  defaultTracks?: readonly AnyTrack[] | undefined;
  onTracksChange?(tracks: AnyTrack[], transaction: Transaction<TItem>): void;
  defaultSelection?: Selection | undefined;
  /** The authority on the current time. A Clock that counts real time without it. Read once, when the Timeline is created. */
  clock?: Clock | undefined;
  /** The unit of every time. `milliseconds()` without it. Read once, when the Timeline is created. */
  timeModel?: TimeModel | undefined;
  /** Gets an error that a change callback or a listener of an event threw. Without it, the error surfaces as an unhandled rejection. */
  onError?: ((error: unknown) => void) | undefined;
}

/** The payload of each event, by name. */
export interface TimelineEvents<TItem extends AnyItem = AnyItem> {
  /** After a Transaction committed. */
  transaction: Transaction<TItem>;
}

export interface TimelineInstance<TItem extends AnyItem = AnyItem> {
  readonly state: {
    readonly items: Readable<ReadonlyMap<string, TItem>>;
    readonly tracks: Readable<ReadonlyMap<string, AnyTrack>>;
    /** The Tracks in display order, without the Tracks below a collapsed one. */
    readonly rows: Readable<readonly TrackRow[]>;
    readonly selection: Readable<Selection>;
    /** The current time, updated ten times a second while playing. For text such as a timecode. `now()` is exact. */
    readonly time: Readable<number>;
    readonly playing: Readable<boolean>;
  };
  readonly commands: CommandFunctions;
  readonly timeModel: TimeModel;
  /** The exact current time, in the unit of the TimeModel, with fractions. */
  now(): number;
  getItem(id: string): TItem | undefined;
  /** The Items of a Track that overlap a range of times, in time order. `undefined` asks for the Items without a Track. */
  queryRange(trackId: string | undefined, start: number, end: number): TItem[];
  /** Sets the given options and keeps the others. An option set to `undefined` is no longer given. */
  setOptions(options: TimelineOptions<TItem>): void;
  /**
   * The only way to change Items and Tracks. Returns the committed Transaction, or `null` when nothing changed.
   * A call inside `write` joins the running Transaction and returns `null`.
   */
  transact(write: (tx: TransactionWriter<TItem>) => void): Transaction<TItem> | null;
  /** Listens to an event. Returns the function that stops listening. */
  on<TName extends keyof TimelineEvents>(
    event: TName,
    listener: (payload: TimelineEvents<TItem>[TName]) => void,
  ): () => void;
}

/** What changed between two sets of records. A record is unchanged when it is the same object. */
function diffOf<TRecord>(from: ReadonlyMap<string, TRecord>, to: ReadonlyMap<string, TRecord>): RecordsDiff<TRecord> {
  // Without a prototype, so an id such as `__proto__` is a key like any other.
  const diff: RecordsDiff<TRecord> = {
    added: Object.create(null),
    updated: Object.create(null),
    removed: Object.create(null),
  };
  for (const [id, record] of to) {
    const before = from.get(id);
    if (before === undefined) {
      diff.added[id] = record;
    } else if (before !== record) {
      diff.updated[id] = [before, record];
    }
  }
  for (const [id, record] of from) {
    if (!to.has(id)) {
      diff.removed[id] = record;
    }
  }
  return diff;
}

// Every JavaScript runtime has these, but the core is compiled without the type library that declares them.
declare function setInterval(handler: () => void, ms: number): unknown;
declare function clearInterval(timer: unknown): void;

/** How often the time of the state follows the Clock while it is playing. */
const TIME_STATE_MS = 100;

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function toRows(tracks: ReadonlyMap<string, AnyTrack>): TrackRow[] {
  if (tracks.size === 0) {
    return [{ trackId: undefined, level: 1 }];
  }
  const children = new Map<string | undefined, AnyTrack[]>();
  for (const track of tracks.values()) {
    const siblings = children.get(track.parentId) ?? [];
    siblings.push(track);
    children.set(track.parentId, siblings);
  }
  const rows: TrackRow[] = [];
  const add = (parentId: string | undefined, level: number): void => {
    for (const track of children.get(parentId) ?? []) {
      rows.push({ trackId: track.id, level });
      if (!track.collapsed) {
        add(track.id, level + 1);
      }
    }
  };
  add(undefined, 1);
  return rows;
}

function byId<TRecord extends { id: string }>(records: readonly TRecord[]): ReadonlyMap<string, TRecord> {
  return new Map(records.map(record => [record.id, record]));
}

export function createTimeline<TItem extends AnyItem = AnyItem>(
  initialOptions: TimelineOptions<TItem> = {},
): TimelineInstance<TItem> {
  let options = initialOptions;
  (options.items ?? options.defaultItems ?? []).forEach(checkItem);
  const items = atom(byId(options.items ?? options.defaultItems ?? []));
  const tracks = atom(byId(options.tracks ?? options.defaultTracks ?? []));
  const timeModel = options.timeModel ?? milliseconds();
  const clock = options.clock ?? createClock();
  // Seconds and back is not exact: 1001 ms would come back as 1000.9999999999999. A millionth of a unit is.
  const now = (): number => Math.round(timeModel.fromSeconds(clock.now()) * 1e6) / 1e6;
  const time = atom(now());
  const playing = atom(clock.playing);
  let timer: unknown = null;
  const followClock = (): void => {
    // The timer first, so that a subscriber of the state that throws does not leave it running or missing.
    if (clock.playing && timer === null) {
      timer = setInterval(() => time.set(now()), TIME_STATE_MS);
    } else if (!clock.playing && timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    batch(() => {
      time.set(now());
      playing.set(clock.playing);
    });
  };
  clock.subscribe(followClock);
  followClock();

  const rangeIndex = createRangeIndex<TItem>();
  rangeIndex.reset(items.get().values());
  const rows = computed(() => toRows(tracks.get()));
  const selection = atom<Selection>(options.defaultSelection ?? { kind: 'item', ids: [] });

  // An equal Selection keeps its object, so nothing that reads it updates.
  function setSelection(next: Selection): void {
    const current = selection.get();
    if (current.kind !== next.kind || !sameIds(current.ids, next.ids)) {
      selection.set(next);
    }
  }

  const listeners: { [TName in keyof TimelineEvents]: Set<(payload: TimelineEvents<TItem>[TName]) => void> } = {
    transaction: new Set(),
  };
  function pruneSelection(): void {
    const { kind, ids } = selection.get();
    const all = items.get();
    setSelection({ kind, ids: ids.filter(id => all.has(id)) });
  }

  /** Runs code of the app. An error in it must not stop the Timeline. */
  function callSafely(run: () => void): void {
    try {
      run();
    } catch (error) {
      if (options.onError) {
        options.onError(error);
      } else {
        void Promise.reject(error);
      }
    }
  }

  // An event that a listener causes waits until every listener got the current one.
  const pendingEmits: (() => void)[] = [];
  let emitting = false;

  function emit<TName extends keyof TimelineEvents>(event: TName, payload: TimelineEvents<TItem>[TName]): void {
    const current = [...listeners[event]];
    pendingEmits.push(() => {
      for (const listener of current) {
        callSafely(() => listener(payload));
      }
    });
    if (emitting) {
      return;
    }
    emitting = true;
    try {
      for (let next = pendingEmits.shift(); next; next = pendingEmits.shift()) {
        next();
      }
    } finally {
      emitting = false;
    }
  }

  let draft: Draft<TItem> | null = null;

  return {
    state: { items, tracks, rows, selection, time, playing },
    transact(write) {
      if (draft) {
        write(draft.writer);
        return null;
      }
      let result: DraftResult<TItem> | null;
      try {
        draft = createDraft(items.get(), tracks.get());
        write(draft.writer);
        result = draft.finish();
      } finally {
        draft = null;
      }
      if (!result) {
        return null;
      }
      const { items: nextItems, tracks: nextTracks, transaction } = result;
      const itemsChanged = nextItems !== items.get();
      const tracksChanged = nextTracks !== tracks.get();
      batch(() => {
        if (itemsChanged && options.items === undefined) {
          // Before the Items, so that nothing reads the new Items with the old index.
          rangeIndex.apply(transaction.items, nextItems.values());
          items.set(nextItems);
          pruneSelection();
        }
        if (tracksChanged && options.tracks === undefined) {
          tracks.set(nextTracks);
        }
      });
      if (itemsChanged) {
        callSafely(() => options.onItemsChange?.([...nextItems.values()], transaction));
      }
      if (tracksChanged) {
        callSafely(() => options.onTracksChange?.([...nextTracks.values()], transaction));
      }
      emit('transaction', transaction);
      return transaction;
    },
    setOptions(next) {
      // Only a new array: an adapter passes the same one again after every render.
      if (next.items !== options.items) {
        next.items?.forEach(checkItem);
      }
      const previous = options;
      options = { ...options, ...next };
      batch(() => {
        if (options.items !== undefined && options.items !== previous.items) {
          const nextItems = byId(options.items);
          rangeIndex.apply(diffOf(items.get(), nextItems), nextItems.values());
          items.set(nextItems);
          pruneSelection();
        }
        if (options.tracks !== undefined && options.tracks !== previous.tracks) {
          tracks.set(byId(options.tracks));
        }
      });
    },
    on(event, listener) {
      listeners[event].add(listener);
      return () => {
        listeners[event].delete(listener);
      };
    },
    queryRange(trackId, start, end) {
      checkFinite('The start of queryRange', start);
      checkFinite('The end of queryRange', end);
      return rangeIndex.query(trackId, start, end);
    },
    timeModel,
    now,
    commands: {
      select: ({ ids }) => setSelection({ kind: 'item', ids: [...ids] }),
      clearSelection: () => setSelection({ kind: 'item', ids: [] }),
      seek(args) {
        checkFinite('The time of a seek', args.time);
        clock.seek(timeModel.toSeconds(args.time));
      },
      play: () => clock.play(),
      pause: () => clock.pause(),
      togglePlay: () => (clock.playing ? clock.pause() : clock.play()),
    },
    getItem: id => items.get().get(id),
  };
}
