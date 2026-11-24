import { type Binding, defaultBindings } from './bindings';
import { checkAtMost, checkFinite, checkInteger, checkItem } from './check';
import { type Clock, createClock, followClock } from './clock';
import type { BaselineCommands, CommandCall, CommandDef, CommandDefs, CommandFunctions } from './commands';
import { type Constraint, constrained, defaultConstraints, limitedTrackDelta } from './constraints';
import { createReported } from './controlled';
import { createEmitter } from './emitter';
import { TimelinedError } from './errors';
import { neighbourOf } from './focus';
import { moved } from './move';
import { createRangeIndex } from './range-index';
import { atom, batch, computed, type Readable } from './reactive';
import type { AnyItem, AnyTrack, Focus, Gesture, GestureChange, Selection, VisibleTrack } from './records';
import { milliseconds, type TimeModel } from './time-model';
import {
  createDraft,
  type Draft,
  type DraftResult,
  type RecordsDiff,
  type Transaction,
  type TransactionWriter,
} from './transaction';
import type { View } from './view';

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
  /** An Item that did not change should stay the same object from one array to the next: only the others are looked at again. */
  items?: readonly TItem[] | undefined;
  defaultItems?: readonly TItem[] | undefined;
  onItemsChange?(items: TItem[], transaction: Transaction<TItem>): void;
  tracks?: readonly AnyTrack[] | undefined;
  defaultTracks?: readonly AnyTrack[] | undefined;
  onTracksChange?(tracks: AnyTrack[], transaction: Transaction<TItem>): void;
  defaultSelection?: Selection | undefined;
  /**
   * The Commands of the app, by name. One with the name of a Command of the core replaces it.
   * Read once, when the Timeline is created.
   */
  commands?: Partial<CommandDefs<TItem>> | undefined;
  /**
   * The keys and their Commands. A list replaces `defaultBindings`. A function gets them and returns the list to use,
   * which is the way to add to them. When two Bindings have the same key, the later one runs.
   */
  bindings?: readonly Binding[] | ((defaults: readonly Binding[]) => readonly Binding[]) | undefined;
  /**
   * The rules for every move of a group of Items. A list replaces `defaultConstraints`. A function gets them and returns
   * the list to use, which is the way to add to them or to replace one by its key. They run in order.
   */
  constraints?:
    | readonly Constraint<TItem>[]
    | ((defaults: readonly Constraint<TItem>[]) => readonly Constraint<TItem>[])
    | undefined;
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
    readonly visibleTracks: Readable<readonly VisibleTrack[]>;
    readonly selection: Readable<Selection>;
    readonly focus: Readable<Focus | null>;
    /** The Gesture in progress. It is not part of the Items, so the owner of controlled Items hears of it only when it commits. */
    readonly gesture: Readable<Gesture | null>;
    /** The Preview: each Item of the Gesture as the Gesture would leave it, by id. Empty without a Gesture. */
    readonly previews: Readable<ReadonlyMap<string, TItem>>;
    /** The current time, updated ten times a second while playing. For text such as a timecode. `now()` is exact. */
    readonly time: Readable<number>;
    readonly playing: Readable<boolean>;
  };
  /** Every Command as a function: `timeline.commands.select({ ids })`. */
  readonly commands: CommandFunctions;
  /**
   * Runs a Command that is given as data, for example from a list of them. Returns whether it did something.
   * `view` is the View that the Command gets in its context: the one that the input came through.
   */
  run(call: CommandCall, view?: View | null): boolean;
  readonly timeModel: TimeModel;
  /** The exact current time, in the unit of the TimeModel, with fractions. */
  now(): number;
  /** The Bindings in use: the defaults, or what the `bindings` option made of them. */
  getBindings(): readonly Binding[];
  /**
   * Starts the Gesture, or changes the one in progress: what an input such as a drag would do to the selected Items.
   * No Item changes until `commitGesture`. `null` ends the Gesture without a change, as the `cancel` Command does.
   * There is no Gesture without a Selection, and a change of the Selection ends it.
   */
  setGesture(change: GestureChange | null): void;
  /**
   * Ends the Gesture and makes its change, in one Transaction. Returns it, or `null` when nothing changed.
   * It writes the Items itself: a `move` Command of the app is not run for it.
   */
  commitGesture(): Transaction<TItem> | null;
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
  (options.items ?? options.defaultItems ?? []).forEach(checkItem);
  const items = atom(byId(options.items ?? options.defaultItems ?? []));
  const tracks = atom(byId(options.tracks ?? options.defaultTracks ?? []));
  const timeModel = options.timeModel ?? milliseconds();
  const clock = options.clock ?? createClock();
  const { time, playing, now } = followClock(clock, timeModel);

  const rangeIndex = createRangeIndex<TItem>();
  rangeIndex.reset(items.get().values());
  const visibleTracks = computed(() => toVisibleTracks(tracks.get()));
  const selection = atom<Selection>(options.defaultSelection ?? { kind: 'item', ids: [] });
  const focus = atom<Focus | null>(null);
  const gesture = atom<Gesture | null>(null);
  const previews = computed((): ReadonlyMap<string, TItem> => {
    const current = gesture.get();
    const all = items.get();
    return new Map(
      (current?.ids ?? []).flatMap(id => {
        const item = all.get(id);
        const change = item && current ? moved(visibleTracks.get(), item, current.delta, current.trackDelta) : null;
        return item && change ? [[id, { ...item, ...change }]] : [];
      }),
    );
  });

  // An equal Selection keeps its object, so nothing that reads it updates.
  function setSelection(next: Selection): void {
    const current = selection.get();
    if (current.kind !== next.kind || !sameIds(current.ids, next.ids)) {
      batch(() => {
        selection.set(next);
        // A Gesture is about the selected Items.
        gesture.set(null);
      });
    }
  }

  function pruneSelection(): void {
    const { kind, ids } = selection.get();
    const all = items.get();
    setSelection({ kind, ids: ids.filter(id => all.has(id)) });
    const focused = focus.get();
    if (focused && !all.has(focused.id)) {
      focus.set(null);
    }
    if (gesture.get()?.ids.some(id => !all.has(id))) {
      gesture.set(null);
    }
  }

  function selectedItems(): TItem[] {
    return selection.get().ids.flatMap(id => items.get().get(id) ?? []);
  }

  /** Moves the selected Items in one Transaction. The change has been through the Constraints already. */
  function moveSelected(delta: number, trackDelta: number): Transaction<TItem> | null {
    return timeline.transact(tx => {
      for (const item of selectedItems()) {
        tx.updateItem(item.id, moved(visibleTracks.get(), item, delta, trackDelta) as Partial<Omit<TItem, 'id'>>);
      }
    });
  }

  function setFocus(id: string): void {
    if (!items.get().has(id)) {
      throw new TimelinedError('unknown-item', `The Item "${id}" does not exist.`);
    }
    if (focus.get()?.id !== id) {
      focus.set({ kind: 'item', id });
    }
  }

  function itemsOf(trackId: string | undefined): TItem[] {
    return rangeIndex.query(trackId, -Number.MAX_VALUE, Number.MAX_VALUE);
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

  const emitter = createEmitter<TimelineEvents<TItem>>(callSafely);

  /** The Bindings in use, with the option they were made from, so a function is called once per option. */
  let bindings: { from: TimelineOptions<TItem>['bindings']; list: readonly Binding[] } | null = null;
  let constraints: { from: TimelineOptions<TItem>['constraints']; list: readonly Constraint<TItem>[] } | null = null;

  /** The change after the Constraints, for the selected Items. `null` when one of them rejected it. */
  function constrainedChange(change: GestureChange, group: readonly TItem[]): GestureChange | null {
    if (!constraints || constraints.from !== options.constraints) {
      const given = options.constraints;
      const list = typeof given === 'function' ? given(defaultConstraints) : (given ?? defaultConstraints);
      constraints = { from: given, list };
    }
    const next = constrained(constraints.list, { ...change, items: group }, { timeline });
    // A group moves to other Tracks only when every Item has one to go to, also without the Track rule.
    if (next?.trackDelta && limitedTrackDelta(visibleTracks.get(), group, next.trackDelta) !== next.trackDelta) {
      return { ...next, trackDelta: 0 };
    }
    return next;
  }

  let draft: Draft<TItem> | null = null;

  const reportedItems = createReported<ReadonlyMap<string, TItem>>();
  const reportedTracks = createReported<ReadonlyMap<string, AnyTrack>>();

  const baseline: { [TName in keyof BaselineCommands]: CommandDef<BaselineCommands[TName], TItem> } = {
    select: {
      run(_, { ids }) {
        setSelection({ kind: 'item', ids: [...ids] });
      },
    },
    clearSelection: {
      run() {
        setSelection({ kind: 'item', ids: [] });
      },
    },
    selectAll: {
      run() {
        setSelection({ kind: 'item', ids: [...items.get().keys()] });
      },
    },
    toggleSelection: {
      run() {
        const id = focus.get()?.id;
        const { ids } = selection.get();
        if (id === undefined) {
          return false;
        }
        setSelection({ kind: 'item', ids: ids.includes(id) ? ids.filter(other => other !== id) : [...ids, id] });
        return true;
      },
    },
    remove: {
      run() {
        const { ids } = selection.get();
        timeline.transact(tx => {
          for (const id of ids) {
            tx.removeItem(id);
          }
        });
      },
    },
    move: {
      run(_, { delta = 0, trackDelta = 0 }) {
        checkFinite('The delta of a move', delta);
        checkInteger('The Track delta of a move', trackDelta);
        const group = selectedItems();
        const change = group.length > 0 ? constrainedChange({ kind: 'move', delta, trackDelta }, group) : null;
        batch(() => {
          // A Gesture shows what its commit would do, and that is no longer true after its Items moved.
          gesture.set(null);
          if (change && (change.delta !== 0 || change.trackDelta !== 0)) {
            moveSelected(change.delta, change.trackDelta);
          }
        });
        // With a Selection the key is taken also when the Items cannot move further, as an arrow key at the last Item is.
        return group.length > 0;
      },
    },
    cancel: {
      run() {
        if (!gesture.get()) {
          return false;
        }
        gesture.set(null);
        return true;
      },
    },
    focus: {
      run(_, { id }) {
        setFocus(id);
      },
    },
    focusNext: {
      run(_, { direction, select = true }) {
        const focused = focus.get();
        const next = neighbourOf(
          visibleTracks.get(),
          itemsOf,
          focused ? items.get().get(focused.id) : undefined,
          direction,
        );
        if (next) {
          batch(() => {
            setFocus(next.id);
            if (select) {
              setSelection({ kind: 'item', ids: [next.id] });
            }
          });
        }
      },
    },
    seek: {
      run(_, args) {
        checkFinite('The time of a seek', args.time);
        clock.seek(timeModel.toSeconds(args.time));
      },
    },
    play: { run: () => clock.play() },
    pause: { run: () => clock.pause() },
    togglePlay: { run: () => (clock.playing ? clock.pause() : clock.play()) },
  };
  const defs: Partial<CommandDefs<TItem>> = { ...baseline, ...options.commands };

  const timeline: TimelineInstance<TItem> = {
    state: { items, tracks, visibleTracks, selection, focus, gesture, previews, time, playing },
    transact(write) {
      if (draft) {
        write(draft.writer);
        return null;
      }
      const baseItems = reportedItems.get() ?? items.get();
      const baseTracks = reportedTracks.get() ?? tracks.get();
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
        reportedItems.set(nextItems);
      }
      if (tracksChanged && options.tracks !== undefined) {
        reportedTracks.set(nextTracks);
      }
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
      emitter.emit('transaction', transaction);
      return transaction;
    },
    setOptions(next) {
      // Only a new array: an adapter passes the same one again after every render.
      if (next.items !== options.items) {
        next.items?.forEach(checkItem);
      }
      const previous = options;
      options = { ...options, ...next };
      // Passing records, changed or not, is the answer of the owner to what it was told.
      if ('items' in next) {
        reportedItems.clear();
      }
      if ('tracks' in next) {
        reportedTracks.clear();
      }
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
    on: emitter.on,
    queryRange(trackId, start, end) {
      checkFinite('The start of queryRange', start);
      checkFinite('The end of queryRange', end);
      checkAtMost('The start of queryRange', start, 'its end', end);
      return rangeIndex.query(trackId, start, end);
    },
    timeModel,
    now,
    getBindings() {
      if (!bindings || bindings.from !== options.bindings) {
        const given = options.bindings;
        const list = typeof given === 'function' ? given(defaultBindings) : (given ?? defaultBindings);
        bindings = { from: given, list };
      }
      return bindings.list;
    },
    run(call, view = null) {
      // The cast: the registry holds a definition per name, and the call pairs a name with the argument of that name.
      const def = defs[call.command] as CommandDef<unknown, TItem> | undefined;
      if (!def) {
        throw new TimelinedError('unknown-command', `The Command "${call.command}" is not registered.`);
      }
      return def.run({ timeline, view }, call.args) !== false;
    },
    // The cast: built by name from the registry, which the type of each function follows.
    commands: Object.fromEntries(
      Object.keys(defs).map(command => [command, (args?: unknown) => timeline.run({ command, args } as CommandCall)]),
    ) as unknown as CommandFunctions,
    setGesture(change) {
      const group = selectedItems();
      if (!change || group.length === 0) {
        gesture.set(null);
        return;
      }
      checkFinite('The delta of a Gesture', change.delta);
      checkInteger('The Track delta of a Gesture', change.trackDelta);
      const next = constrainedChange(change, group);
      // A rejected change keeps the last one that was allowed.
      if (!next) {
        return;
      }
      const ids = group.map(item => item.id);
      const current = gesture.get();
      // An equal Gesture keeps its object, as an equal Selection does.
      if (
        !(current && sameIds(current.ids, ids)) ||
        current.delta !== next.delta ||
        current.trackDelta !== next.trackDelta
      ) {
        gesture.set({ ...next, ids });
      }
    },
    commitGesture() {
      const current = gesture.get();
      if (!current) {
        return null;
      }
      let transaction: Transaction<TItem> | null = null;
      batch(() => {
        gesture.set(null);
        if (current.delta !== 0 || current.trackDelta !== 0) {
          transaction = moveSelected(current.delta, current.trackDelta);
        }
      });
      return transaction;
    },
    getItem: id => items.get().get(id),
  };
  return timeline;
}
