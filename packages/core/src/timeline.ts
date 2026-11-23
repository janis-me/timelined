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

export interface TimelineOptions<TItem extends AnyItem = AnyItem> {
  defaultItems?: readonly TItem[];
  defaultTracks?: readonly AnyTrack[];
  defaultSelection?: Selection;
  /** Gets an error that a listener of an event threw. Without it, the error surfaces as an unhandled rejection. */
  onError?: (error: unknown) => void;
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

export function createTimeline<TItem extends AnyItem = AnyItem>(
  options: TimelineOptions<TItem> = {},
): TimelineInstance<TItem> {
  const items = atom<ReadonlyMap<string, TItem>>(new Map((options.defaultItems ?? []).map(item => [item.id, item])));
  const tracks = atom<ReadonlyMap<string, AnyTrack>>(
    new Map((options.defaultTracks ?? []).map(track => [track.id, track])),
  );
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
  const onError =
    options.onError ??
    ((error: unknown) => {
      void Promise.reject(error);
    });

  // An event that a listener causes waits until every listener got the current one.
  const pendingEmits: (() => void)[] = [];
  let emitting = false;

  function emit<TName extends keyof TimelineEvents>(event: TName, payload: TimelineEvents<TItem>[TName]): void {
    const current = [...listeners[event]];
    pendingEmits.push(() => {
      for (const listener of current) {
        // One listener that throws must not stop the others.
        try {
          listener(payload);
        } catch (error) {
          onError(error);
        }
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
    state: { items, tracks, visibleTracks, selection },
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
      batch(() => {
        items.set(nextItems);
        tracks.set(nextTracks);
        const current = selection.get();
        setSelection({
          kind: current.kind,
          ids: current.ids.filter(id => !Object.hasOwn(transaction.items.removed, id)),
        });
      });
      emit('transaction', result.transaction);
      return result.transaction;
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
