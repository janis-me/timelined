import { atom, batch, computed, type Readable } from './reactive';
import type { AnyItem, AnyTrack, Selection, VisibleTrack } from './records';
import { createDraft, type Draft, type DraftResult, type Transaction, type TransactionWriter } from './transaction';

/** The argument of each Command, by name. `undefined` means the Command takes none. */
export interface Commands {
  select: { ids: readonly string[] };
  clearSelection: undefined;
}

export type CommandFunctions = {
  [TName in keyof Commands]: Commands[TName] extends undefined ? () => void : (args: Commands[TName]) => void;
};

/**
 * Items and Tracks are controlled when `items` or `tracks` is given: a Transaction then changes nothing itself.
 * It is reported to the change callback, and the owner passes the next value back with `setOptions`.
 * With only a default value, a Transaction changes the value and the change callback is still called.
 *
 * Transactions that follow each other without a pause, such as two in one event, build on the value that was
 * last reported, so an owner can store the reported value. A Transaction after the owner passed a value, changed or not,
 * builds on that value. So does one after a pause in which the owner passed none: it rejected the change.
 *
 * `undefined` means the same as a missing option.
 */
export interface TimelineOptions<TItem extends AnyItem = AnyItem> {
  items?: readonly TItem[] | undefined;
  defaultItems?: readonly TItem[] | undefined;
  onItemsChange?(items: TItem[], transaction: Transaction<TItem>): void;
  tracks?: readonly AnyTrack[] | undefined;
  defaultTracks?: readonly AnyTrack[] | undefined;
  onTracksChange?(tracks: AnyTrack[], transaction: Transaction<TItem>): void;
  defaultSelection?: Selection | undefined;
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
    readonly visibleTracks: Readable<readonly VisibleTrack[]>;
    readonly selection: Readable<Selection>;
  };
  readonly commands: CommandFunctions;
  getItem(id: string): TItem | undefined;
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

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function toVisibleTracks(tracks: ReadonlyMap<string, AnyTrack>): VisibleTrack[] {
  if (tracks.size === 0) {
    return [{ trackId: undefined, level: 1 }];
  }
  const children = new Map<string | undefined, AnyTrack[]>();
  for (const track of tracks.values()) {
    const siblings = children.get(track.parentId) ?? [];
    siblings.push(track);
    children.set(track.parentId, siblings);
  }
  const visibleTracks: VisibleTrack[] = [];
  const add = (parentId: string | undefined, level: number): void => {
    for (const track of children.get(parentId) ?? []) {
      visibleTracks.push({ trackId: track.id, level });
      if (!track.collapsed) {
        add(track.id, level + 1);
      }
    }
  };
  add(undefined, 1);
  return visibleTracks;
}

function byId<TRecord extends { id: string }>(records: readonly TRecord[]): ReadonlyMap<string, TRecord> {
  return new Map(records.map(record => [record.id, record]));
}

export function createTimeline<TItem extends AnyItem = AnyItem>(
  initialOptions: TimelineOptions<TItem> = {},
): TimelineInstance<TItem> {
  let options = initialOptions;
  const items = atom(byId(options.items ?? options.defaultItems ?? []));
  const tracks = atom(byId(options.tracks ?? options.defaultTracks ?? []));
  const visibleTracks = computed(() => toVisibleTracks(tracks.get()));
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

  // What the owner of controlled records was last told. Kept until it passes records again, and at most
  // until the code that made the change is done: an owner that has not answered by then has rejected it.
  let reportedItems: ReadonlyMap<string, TItem> | null = null;
  let reportedTracks: ReadonlyMap<string, AnyTrack> | null = null;
  const forgetReported = (): void => {
    reportedItems = null;
    reportedTracks = null;
  };

  return {
    state: { items, tracks, visibleTracks, selection },
    transact(write) {
      if (draft) {
        write(draft.writer);
        return null;
      }
      const baseItems = reportedItems ?? items.get();
      const baseTracks = reportedTracks ?? tracks.get();
      let result: DraftResult<TItem> | null;
      try {
        draft = createDraft(baseItems, baseTracks);
        write(draft.writer);
        result = draft.finish();
      } finally {
        draft = null;
      }
      if (!result) {
        return null;
      }
      const { items: nextItems, tracks: nextTracks, transaction } = result;
      const itemsChanged = nextItems !== baseItems;
      const tracksChanged = nextTracks !== baseTracks;
      if (itemsChanged && options.items !== undefined) {
        reportedItems = nextItems;
      }
      if (tracksChanged && options.tracks !== undefined) {
        reportedTracks = nextTracks;
      }
      if (reportedItems || reportedTracks) {
        void Promise.resolve().then(forgetReported);
      }
      batch(() => {
        if (itemsChanged && options.items === undefined) {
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
      const previous = options;
      options = { ...options, ...next };
      // Passing records, changed or not, is the answer of the owner to what it was told.
      if ('items' in next) {
        reportedItems = null;
      }
      if ('tracks' in next) {
        reportedTracks = null;
      }
      batch(() => {
        if (options.items !== undefined && options.items !== previous.items) {
          items.set(byId(options.items));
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
    commands: {
      select: ({ ids }) => setSelection({ kind: 'item', ids: [...ids] }),
      clearSelection: () => setSelection({ kind: 'item', ids: [] }),
    },
    getItem: id => items.get().get(id),
  };
}
