import { defaultMessages, type Messages } from './announcements';
import {
  type Binding,
  editingBindings,
  focusBindings,
  grabBindings,
  playbackBindings,
  selectionBindings,
} from './bindings';
import { changed } from './change';
import { checkAtMost, checkFinite, checkInteger, checkItem } from './check';
import { type Clock, createClock, followClock } from './clock';
import type { BaselineCommands, CommandCall, CommandDef, CommandDefs, CommandFunctions } from './commands';
import { type Constraint, constrained, defaultConstraints, limitedTrackDelta } from './constraints';
import { createReported } from './controlled';
import { createEmitter } from './emitter';
import { TimelinedError } from './errors';
import { neighbourOf } from './focus';
import { type CreateIdContext, randomId } from './ids';
import {
  type ItemOptions,
  type ItemTypeDef,
  itemTypeOf,
  type PartialItemOptions,
  resolveItemOptions,
} from './item-options';
import { byOrder, checkTrackOrder, type OrderKey, orderAfter } from './order';
import { configKeys, type ListOption, type Plugin, pluginList, resolveConfig, type TimelineConfig } from './plugins';
import { createRangeIndex } from './range-index';
import { atom, batch, computed, type Readable } from './reactive';
import type {
  AnyItem,
  AnyTrack,
  Focus,
  Gesture,
  GestureChange,
  Grab,
  GrabPart,
  Selection,
  VisibleTrack,
} from './records';
import { defaultSnapSources, type SnapSource } from './snapping';
import { milliseconds, type TimeModel } from './time-model';
import {
  createDraft,
  type Draft,
  type DraftContext,
  type RecordsDiff,
  type Transaction,
  type TransactionMeta,
  type TransactionSource,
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
   * The keys and their Commands. A list replaces the Bindings of the Plugins. A function gets them and returns the list
   * to use, which is the way to add to them. When two Bindings have the same key, the later one runs.
   */
  bindings?: readonly Binding[] | ((defaults: readonly Binding[]) => readonly Binding[]) | undefined;
  /**
   * The rules for every move of a group of Items. A list replaces the Constraints of the Plugins. A function gets them
   * and returns the list to use, which is the way to add to them or to replace one by its key. They run in order.
   */
  constraints?:
    | readonly Constraint<TItem>[]
    | ((defaults: readonly Constraint<TItem>[]) => readonly Constraint<TItem>[])
    | undefined;
  /**
   * What a drag snaps to. A list replaces the snap sources of the Plugins. A function gets them and returns the list to
   * use, which is the way to add to them or to remove one by its key. Whether a View snaps, and from how far, are options
   * of the View.
   */
  snapSources?:
    | readonly SnapSource<TItem>[]
    | ((defaults: readonly SnapSource<TItem>[]) => readonly SnapSource<TItem>[])
    | undefined;
  /** What may happen to every Item, unless its Track, its type or the Item itself says otherwise. */
  itemOptions?: PartialItemOptions | undefined;
  /** What the Items of each type share, by the name in `item.type`. An Item without a type has the type "default". */
  itemTypes?: Readonly<Record<string, ItemTypeDef<TItem>>> | undefined;
  /**
   * The Items of a range of the Selection, from a Shift-click or Shift and an arrow key, from the anchor to another Item.
   * Without it: the Items that overlap the time from the one to the other, on the Tracks between them, or only the two
   * when one of them is on a Track that is not displayed.
   */
  selectionRange?(context: { from: TItem; to: TItem; timeline: TimelineInstance<TItem> }): readonly string[];
  /**
   * The Plugins of the Timeline. A list replaces the default Plugins. A function gets them and returns the list to use,
   * which is the way to add to them or to leave one out. A Plugin with the name of a default takes its place. Make a
   * Plugin once and pass it in, also from the function: a new Plugin object is a new Plugin, whose setup runs again.
   */
  plugins?: ListOption<Plugin<TItem>>;
  /**
   * Gives the id of a new Item that a Command makes, such as the right part of a split, and of every Transaction. A
   * random UUID without it. `context.source` is there only for an Item, so check `context.kind` first.
   */
  createId?(context: CreateIdContext<TItem>): string;
  /** The texts that screen readers announce while keys edit Items, in place of the ones of `defaultMessages`. */
  messages?: Partial<Messages<TItem>> | undefined;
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
  /** A text for screen readers about what keys did, such as a step of a grab. An adapter puts it in a live region. */
  announce: { message: string };
}

/** What a `beforeCommit` hook knows besides the writer. */
export interface BeforeCommitContext<TItem extends AnyItem = AnyItem>
  extends Pick<Transaction<TItem>, 'source' | 'command' | 'meta'> {
  /**
   * What the function of the Transaction changed, before any hook ran. A hook that reacts to an edit reads it here,
   * so it does not react to what hooks wrote, its own writes included. A hook that keeps records right whoever changed
   * them, such as one that moves the offset of an audio clip with a trim of its start, reads `tx.diff()` instead.
   */
  edit: Pick<Transaction<TItem>, 'items' | 'tracks'>;
  /**
   * True while the hook runs for the Preview of a Gesture: on a draft that is thrown away, again for each change of the
   * Gesture, so in every frame of a drag. A hook must only write into `tx`; one that also does something else, such as
   * a request, does it only when this is false.
   */
  preview: boolean;
  timeline: TimelineInstance<TItem>;
}

/** A hook of `beforeCommit`. It gets the writer of the Transaction, and what it is about. */
export type BeforeCommitHook<TItem extends AnyItem = AnyItem> = (
  tx: TransactionWriter<TItem>,
  context: BeforeCommitContext<TItem>,
) => void;

const MAX_HOOK_ROUNDS = 100;

const NO_PREVIEW: { items: ReadonlyMap<string, never>; removed: ReadonlySet<string> } = {
  items: new Map<string, never>(),
  removed: new Set(),
};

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
    /**
     * The Preview: each Item that the commit of the Gesture would change or add, as it would leave it, by id. The
     * `beforeCommit` hooks run for it, so it shows what they write too. An added Item has an id of the Preview, which
     * stays while the Gesture changes; the commit gives it one from `createId`. Empty without a Gesture.
     */
    readonly previews: Readable<ReadonlyMap<string, TItem>>;
    /** The ids of the Items that the commit of the Gesture would remove. Empty without a Gesture. */
    readonly previewRemoved: Readable<ReadonlySet<string>>;
    /**
     * The part of the selected Items that keys grabbed, while the grab mode is on: Bindings with `when: 'grab'` apply
     * then, and no others. `null` without a grab, also during a Gesture of a drag.
     */
    readonly grab: Readable<Grab | null>;
    /** The current time, updated ten times a second while playing. For text such as a timecode. `now()` is exact. */
    readonly time: Readable<number>;
    readonly playing: Readable<boolean>;
    /**
     * What the default Plugins, the Plugins and the options configure, merged. It changes with any of them. Typed with
     * the loose Item type, so a Timeline of a narrower one still is a `TimelineInstance`.
     */
    readonly config: Readable<TimelineConfig>;
  };
  /** Adds a Plugin after the others. Returns the function that removes it. */
  use(plugin: Plugin<TItem>): () => void;
  /**
   * Runs the `setup` of every Plugin, and of every Plugin added later, until the function it returns is called. It can
   * run again after that. Several owners can mount one Timeline: the setups are undone when the last one unmounts.
   */
  mount(): () => void;
  /**
   * Every Command of the config as a function: `timeline.commands.select({ ids })`. A Command that no Plugin in the list
   * brings is `undefined` here, though its type says it is there: check with `'select' in timeline.commands`.
   */
  readonly commands: CommandFunctions;
  /**
   * Runs a Command that is given as data, for example from a list of them. Returns whether it did something.
   * `view` is the View that the Command gets in its context: the one that the input came through.
   */
  run(call: CommandCall, view?: View | null): boolean;
  readonly timeModel: TimeModel;
  /** The exact current time, in the unit of the TimeModel, with fractions. */
  now(): number;
  /** The snap sources in use: the defaults, or what the `snapSources` option made of them. */
  getSnapSources(): readonly SnapSource<TItem>[];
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
   * It writes the Items itself, so a `move` Command of the app is not run for it: Commands are the entries for keys
   * and code. A rule for every edit, such as a ripple, goes in a `beforeCommit` hook, which runs for a drag, for keys
   * and for the Preview.
   */
  commitGesture(meta?: TransactionMeta): Transaction<TItem> | null;
  /**
   * Adds a hook that runs before each Transaction commits, after its function: it can write more into it, or abort it.
   * The hooks run again until a round leaves every record as it found it, compared one level deep, so a hook writes a
   * value that did not change as the same object. They do not run for the sources `history` and `remote`. Returns the
   * function that removes it.
   */
  beforeCommit(hook: BeforeCommitHook<TItem>): () => void;
  getItem(id: string): TItem | undefined;
  /** What may happen to an Item, from all the levels of options. Throws for an Item that does not exist. */
  getItemOptions(id: string): ItemOptions;
  /** The Items of a Track that overlap a range of times, in time order. `undefined` asks for the Items without a Track. */
  queryRange(trackId: string | undefined, start: number, end: number): TItem[];
  /** Sets the given options and keeps the others. An option set to `undefined` is no longer given. */
  setOptions(options: TimelineOptions<TItem>): void;
  /**
   * The only way to change Items and Tracks. Returns the committed Transaction, or `null` when nothing changed.
   * A call inside `write` joins the running Transaction and returns `null`.
   */
  transact(write: (tx: TransactionWriter<TItem>) => void, meta?: TransactionMeta): Transaction<TItem> | null;
  /** Whether a Transaction is running, so that a `transact` now would join it. */
  isTransacting(): boolean;
  /**
   * Makes the changes of a diff from outside in one Transaction, such as the inverted diff of an undo or a change of a
   * collaborator. An update writes only the fields that it changed onto the record as it is now, so a change made in
   * between to another field is kept, and it is skipped for a record that is gone. Fields are compared by identity, so
   * an object that was created again, such as `data` parsed from JSON, counts as changed. An added record replaces the
   * one with its id, and a removed one goes if it is there, with the Items that are still on a removed Track.
   */
  apply(
    diff: { items?: RecordsDiff<TItem> | undefined; tracks?: RecordsDiff<AnyTrack> | undefined },
    meta?: TransactionMeta,
  ): Transaction<TItem> | null;
  /** Listens to an event. Returns the function that stops listening. */
  on<TName extends keyof TimelineEvents>(
    event: TName,
    listener: (payload: TimelineEvents<TItem>[TName]) => void,
  ): () => void;
}

/**
 * A record with the fields that an update changed, from `from` to `to`, written onto it: a field that `to` lacks is
 * removed. The other fields stay as they are now, so a change made in between is kept.
 */
function patched<TRecord extends object>(current: TRecord, from: TRecord, to: TRecord): TRecord {
  const next = new Map(Object.entries(current));
  const before = new Map(Object.entries(from));
  const after = new Map(Object.entries(to));
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    if (before.has(key) !== after.has(key) || before.get(key) !== after.get(key)) {
      if (after.has(key)) {
        next.set(key, after.get(key));
      } else {
        next.delete(key);
      }
    }
  }
  // The cast: a copy of the record with some of its own fields set or removed, as the diff has them.
  return Object.fromEntries(next) as TRecord;
}

/** Puts the added records, and writes each update onto its record as it is now. An update of a record that is gone is skipped. */
function putChanges<TRecord extends object>(
  diff: RecordsDiff<TRecord> | undefined,
  get: (id: string) => TRecord | undefined,
  put: (record: TRecord) => void,
): void {
  for (const record of Object.values(diff?.added ?? {})) {
    put(record);
  }
  for (const [id, [from, to]] of Object.entries(diff?.updated ?? {})) {
    const current = get(id);
    if (current) {
      put(patched(current, from, to));
    }
  }
}

function removeChanges(diff: RecordsDiff<unknown> | undefined, remove: (id: string) => void): void {
  for (const id of Object.keys(diff?.removed ?? {})) {
    remove(id);
  }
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

function samePlace(a: AnyItem | undefined, b: AnyItem | undefined): boolean {
  return (
    a !== undefined && b !== undefined && a.start === b.start && a.duration === b.duration && a.trackId === b.trackId
  );
}

function sameChange(a: GestureChange, b: GestureChange): boolean {
  if (a.kind === 'move') {
    return b.kind === 'move' && a.delta === b.delta && a.trackDelta === b.trackDelta;
  }
  return b.kind === 'resize' && a.delta === b.delta && a.edge === b.edge;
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
    for (const track of byOrder(children.get(parentId) ?? [])) {
      visibleTracks.push({ trackId: track.id, level });
      if (!track.collapsed) {
        add(track.id, level + 1);
      }
    }
  };
  add(undefined, 1);
  return visibleTracks;
}

/** The Tracks, each without a key with one after the highest key so far among its siblings. */
function withOrder(tracks: readonly AnyTrack[]): AnyTrack[] {
  const highest = new Map<string | undefined, OrderKey>();
  return tracks.map(track => {
    const last = highest.get(track.parentId);
    const order = track.order ?? orderAfter([last]);
    if (last === undefined || order > last) {
      highest.set(track.parentId, order);
    }
    return track.order === undefined ? { ...track, order } : track;
  });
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
  (options.tracks ?? options.defaultTracks ?? []).forEach(checkTrackOrder);
  const tracks = atom(byId(options.tracks ?? withOrder(options.defaultTracks ?? [])));
  const timeModel = options.timeModel ?? milliseconds();
  const clock = options.clock ?? createClock();
  const { time, playing, now } = followClock(clock, timeModel);

  const rangeIndex = createRangeIndex<TItem>();
  rangeIndex.reset(items.get().values());
  const visibleTracks = computed(() => toVisibleTracks(tracks.get()));
  const selection = atom<Selection>(options.defaultSelection ?? { kind: 'item', ids: [] });
  const focus = atom<Focus | null>(null);
  const gesture = atom<Gesture | null>(null);
  // The part that keys grabbed. It counts only while there is a Gesture, which a drag or the app replaces.
  const grabPart = atom<GrabPart | null>(null);
  const grab = computed(
    (): Grab | null => {
      const part = grabPart.get();
      return part && gesture.get() ? { part } : null;
    },
    (current, next) => current?.part === next?.part,
  );
  // What threw last for which Items, so a broken hook is reported once for a drag and not in every frame of it.
  let failed: { ids: readonly string[]; message: string } | null = null;
  const previewState = computed((): { items: ReadonlyMap<string, TItem>; removed: ReadonlySet<string> } => {
    const current = gesture.get();
    if (!current) {
      return NO_PREVIEW;
    }
    // A Gesture that changes nothing commits nothing, so no hook runs for it either.
    const changes = current.delta !== 0 || (current.kind === 'move' && current.trackDelta !== 0);
    let diff: Pick<Transaction<TItem>, 'items' | 'tracks'> | null;
    try {
      diff = previewOf(current, changes);
    } catch (error) {
      // The commit would throw it to its caller. Until then the Preview shows the change of the Gesture alone.
      const message = String(error);
      if (!(failed && failed.message === message && sameIds(failed.ids, current.ids))) {
        failed = { ids: current.ids, message };
        callSafely(() => {
          throw error;
        });
      }
      try {
        diff = previewOf(current, false);
      } catch {
        // The change itself is invalid, so the commit would throw for it, without a Preview to show.
        return NO_PREVIEW;
      }
    }
    if (!diff) {
      return NO_PREVIEW;
    }
    const { updated, added, removed } = diff.items;
    const all = items.get();
    // Every Item of the Gesture is in it, also one that does not change, so it is where the Gesture shows it.
    const ofGesture = current.ids.flatMap((id): [string, TItem][] => {
      const item = updated[id]?.[1] ?? all.get(id);
      return item && !(id in removed) ? [[id, item]] : [];
    });
    return {
      items: new Map([
        ...ofGesture,
        ...Object.entries(updated).map(([id, [, to]]): [string, TItem] => [id, to]),
        ...Object.entries(added),
      ]),
      removed: new Set(Object.keys(removed)),
    };
  });
  const previews = computed(() => previewState.get().items);
  const previewRemoved = computed(() => previewState.get().removed);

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

  /** After new Items: drops what points at an Item that is gone. */
  function pruneSelection(before: ReadonlyMap<string, TItem>): void {
    const { kind, ids } = selection.get();
    const all = items.get();
    setSelection({ kind, ids: ids.filter(id => all.has(id)) });
    const focused = focus.get();
    if (focused && !all.has(focused.id)) {
      focus.set(null);
    }
    // Also when one of its Items changed in time or Track: its change went through the Constraints with the Items as they
    // were. The values and not the objects, because an owner of controlled Items may pass new objects on every render.
    if (gesture.get()?.ids.some(id => !samePlace(all.get(id), before.get(id)))) {
      gesture.set(null);
    }
  }

  function selectedItems(): TItem[] {
    return selection.get().ids.flatMap(id => items.get().get(id) ?? []);
  }

  // Item records are immutable, so the options of one stay the same until the Tracks or the options change.
  let optionsCache: {
    tracks: ReadonlyMap<string, AnyTrack>;
    itemOptions: PartialItemOptions;
    itemTypes: TimelineConfig<TItem>['itemTypes'];
    byItem: WeakMap<TItem, ItemOptions>;
  } | null = null;

  function optionsOf(item: TItem): ItemOptions {
    const { itemOptions, itemTypes } = config.get();
    if (
      optionsCache?.tracks !== tracks.get() ||
      optionsCache.itemOptions !== itemOptions ||
      optionsCache.itemTypes !== itemTypes
    ) {
      optionsCache = { tracks: tracks.get(), itemOptions, itemTypes, byItem: new WeakMap() };
    }
    let resolved = optionsCache.byItem.get(item);
    if (!resolved) {
      resolved = resolveItemOptions(item, optionsCache.tracks, itemOptions, itemTypes);
      optionsCache.byItem.set(item, resolved);
    }
    return resolved;
  }

  /**
   * Whether the options of an Item allow a change, and for a resize, whether it has a duration. An Item that is not
   * selectable takes no change, also when it was selected before its options said so.
   */
  function canChange(item: TItem, change: GestureChange): boolean {
    const { selectable: canSelect, movable, resizable } = optionsOf(item);
    if (!canSelect) {
      return false;
    }
    if (change.kind === 'move') {
      return movable;
    }
    return item.duration !== undefined && (resizable === 'both' || resizable === change.edge);
  }

  /** The change for one Item of a group: an Item that may not change its Track moves in time only. */
  function changeFor(item: TItem, change: GestureChange): GestureChange {
    return change.kind === 'move' && change.trackDelta !== 0 && !optionsOf(item).trackChangeable
      ? { ...change, trackDelta: 0 }
      : change;
  }

  // Where a range of the Selection starts, and the ids of the last range from it, which the next range replaces.
  let anchor: { id: string; range: readonly string[] } | null = null;

  /** Replaces the Selection. One Item is the anchor of the next range. */
  function selectOnly(ids: readonly string[]): void {
    const allowed = selectable(ids);
    const [only] = allowed;
    anchor = allowed.length === 1 && only !== undefined ? { id: only, range: [only] } : null;
    setSelection({ kind: 'item', ids: allowed });
  }

  /** The ids of a range of the Selection from one Item to another. */
  function rangeOf(from: TItem, to: TItem): string[] {
    return selectable(
      options.selectionRange
        ? options.selectionRange({ from, to, timeline })
        : defaultRange(visibleTracks.get(), from, to),
    );
  }

  /**
   * The Items that overlap the time from the start of the earlier of two Items to the end of the later one, on the
   * Tracks from the one to the other. An Item that only touches that time is not in it.
   */
  function defaultRange(visible: readonly VisibleTrack[], from: TItem, to: TItem): string[] {
    const indexOf = (item: TItem) => visible.findIndex(visibleTrack => visibleTrack.trackId === item.trackId);
    const [first, last] = [indexOf(from), indexOf(to)].sort((x, y) => x - y) as [number, number];
    if (first === -1) {
      return [from.id, to.id];
    }
    const start = Math.min(from.start, to.start);
    const end = Math.max(from.start + (from.duration ?? 0), to.start + (to.duration ?? 0));
    const inside = (item: TItem) =>
      item.duration === undefined
        ? item.start >= start && item.start <= end
        : item.start < end && item.start + item.duration > start;
    const ids = visible
      .slice(first, last + 1)
      .flatMap(({ trackId }) => rangeIndex.query(trackId, start, end).filter(inside))
      .map(item => item.id);
    return [...new Set([from.id, ...ids, to.id])];
  }

  /** The ids without the Items whose options keep them out of the Selection. */
  function selectable(ids: readonly string[]): string[] {
    const all = items.get();
    return ids.filter(id => {
      const item = all.get(id);
      return item === undefined || optionsOf(item).selectable;
    });
  }

  /** The selected Items that a change is about: the ones that the change can be made to. */
  function groupFor(change: GestureChange): TItem[] {
    return selectedItems().filter(item => canChange(item, change));
  }

  /** Makes a change in one Transaction, or none when it changes nothing. It has been through the Constraints already. */
  function makeChange(
    change: GestureChange,
    group: readonly TItem[],
    meta?: TransactionMeta,
  ): Transaction<TItem> | null {
    if (change.delta === 0 && (change.kind !== 'move' || change.trackDelta === 0)) {
      return null;
    }
    return timeline.transact(tx => {
      for (const item of group) {
        tx.updateItem(
          item.id,
          changed(visibleTracks.get(), item, changeFor(item, change)) as Partial<Omit<TItem, 'id'>>,
        );
      }
    }, meta);
  }

  function changeGesture(change: GestureChange | null): void {
    const group = change ? groupFor(change) : [];
    if (!change || group.length === 0) {
      gesture.set(null);
      return;
    }
    checkFinite('The delta of a Gesture', change.delta);
    if (change.kind === 'move') {
      checkInteger('The Track delta of a Gesture', change.trackDelta);
    }
    const next = constrainedChange(change, group);
    // A rejected change keeps the last one that was allowed.
    if (!next) {
      return;
    }
    const ids = group.map(item => item.id);
    const current = gesture.get();
    // An equal Gesture keeps its object, as an equal Selection does.
    if (!(current && sameIds(current.ids, ids) && sameChange(current, next))) {
      gesture.set({ ...next, ids });
    }
  }

  /** The Item with the Focus among the Items of a Gesture, or else the first one: what a grab is said about. */
  function grabbedItem(current: Gesture, preview: boolean): TItem | undefined {
    const focused = focus.get()?.id;
    const id = current.ids.find(other => other === focused) ?? current.ids[0];
    return id === undefined ? undefined : ((preview ? previews.get().get(id) : undefined) ?? items.get().get(id));
  }

  /** The time of the grabbed part of that Item, in the Preview or as the Item is. */
  function grabbedTime(current: Gesture, preview = true): number | null {
    const shown = grabbedItem(current, preview);
    return shown ? timeOfGrab(current, shown) : null;
  }

  /** The time of the grabbed part of the Item: its end for a resize of the end, else its start. */
  function timeOfGrab(current: Gesture, shown: TItem): number {
    const isEnd = current.kind === 'resize' && current.edge === 'end';
    return isEnd ? shown.start + (shown.duration ?? 0) : shown.start;
  }

  /** The time one key step away: from the View of the key, or without one by the fixed step of the TimeModel or 1. */
  function keyStepFrom(view: View | null, from: number, direction: 'earlier' | 'later', large: boolean): number {
    if (view) {
      return view.stepFrom(from, direction, large);
    }
    const steps = timeModel.steps;
    return from + (direction === 'later' ? 1 : -1) * ((large ? steps?.large : steps?.small) ?? 1);
  }

  /** The Gesture of a grab after one key step, or `null` when the step cannot apply, such as up for an edge. */
  function steppedGesture(
    current: Gesture,
    direction: 'earlier' | 'later' | 'up' | 'down',
    large: boolean,
    view: View | null,
  ): GestureChange | null {
    if (direction === 'up' || direction === 'down') {
      const trackStep = direction === 'down' ? 1 : -1;
      return current.kind === 'move' ? { ...current, trackDelta: current.trackDelta + trackStep } : null;
    }
    // From where the Gesture alone puts the Item, not where a hook holds it, or a held Item would build up delta.
    const item = grabbedItem(current, false);
    if (!item) {
      return null;
    }
    const from = timeOfGrab(current, { ...item, ...changed(visibleTracks.get(), item, changeFor(item, current)) });
    return { ...current, delta: current.delta + Math.round(keyStepFrom(view, from, direction, large) - from) };
  }

  // Whether the last step changed nothing, so the limit is said once.
  let atLimit = false;

  function announce<TName extends keyof Messages>(name: TName, context: Parameters<Messages<TItem>[TName]>[0]): void {
    // The casts: each message gets the context of its own name.
    const message = (options.messages?.[name] ?? defaultMessages[name]) as (context: unknown) => string;
    const text = message(context);
    if (text) {
      emitter.emit('announce', { message: text });
    }
  }

  function groupOf(current: Gesture): TItem[] {
    const all = items.get();
    return current.ids.flatMap(id => all.get(id) ?? []);
  }

  /** Says what a grab is now: its start, or the part that was picked, or its step. */
  function announceGrab(kind: 'grab' | 'part' | 'step', trackChanged = false): void {
    const current = gesture.get();
    const part = grabPart.get();
    const at = current ? grabbedTime(current) : null;
    if (!(current && part && at !== null)) {
      return;
    }
    const formatted = formatTime(at);
    if (kind === 'grab') {
      const item = grabbedItem(current, false);
      announce('grab', { items: groupOf(current), name: item?.label ?? item?.id ?? '', part });
    } else if (kind === 'part') {
      announce('part', { part, time: at, formatted });
    } else {
      const trackId = grabbedItem(current, true)?.trackId;
      const trackIndex = visibleTracks.get().findIndex(visibleTrack => visibleTrack.trackId === trackId);
      announce('step', { items: groupOf(current), part, time: at, formatted, trackIndex, trackChanged });
    }
  }

  /** What the move and resize Commands do. With a group the key is taken also when it cannot change further. */
  /** Returns the change after the Constraints, `null` when they rejected it, or `false` without Items to change. */
  /**
   * Makes a change to the selected Items, after the Constraints. Returns the Transaction, `null` when nothing changed
   * because a Constraint or a `beforeCommit` hook stopped it, or `false` when no selected Item can take the change.
   */
  function runChange(change: GestureChange): Transaction<TItem> | null | false {
    const group = groupFor(change);
    if (group.length === 0) {
      gesture.set(null);
      return false;
    }
    const next = constrainedChange(change, group);
    let transaction: Transaction<TItem> | null = null;
    batch(() => {
      // A Gesture shows what its commit would do, and that is no longer true after its Items changed.
      gesture.set(null);
      if (next) {
        transaction = makeChange(next, group);
      }
    });
    return transaction;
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

  /** Cuts each Item at `at`, in one Transaction. The left part keeps the id. */
  function splitItems(group: readonly TItem[], at: number): void {
    if (group.length === 0) {
      return;
    }
    timeline.transact(tx => {
      for (const item of group) {
        tx.splitItem(item.id, at);
      }
    });
  }

  /** The two parts of a split: the left keeps the id, the right gets a new one, and the type changes their data. */
  function splitParts(
    item: TItem,
    at: number,
    id = options.createId ? options.createId({ kind: 'item', source: item }) : randomId(),
  ): [Partial<Omit<TItem, 'id'>>, TItem] {
    const end = item.start + (item.duration ?? 0);
    const [left, right] = itemTypeOf(item, config.get().itemTypes)?.onSplit?.(item, at) ?? [{}, {}];
    return [
      { ...left, duration: at - item.start } as Partial<Omit<TItem, 'id'>>,
      { ...item, ...right, id, start: at, duration: end - at },
    ];
  }

  function constraintList(): readonly Constraint<TItem>[] {
    return config.get().constraints;
  }

  /** The change after the Constraints, for the selected Items. `null` when one of them rejected it. */
  function constrainedChange(change: GestureChange, group: readonly TItem[]): GestureChange | null {
    const next = constrained(constraintList(), { ...change, items: group }, { timeline });
    // The Items that change Track do so only when each of them has one to go to, also without the Track rule.
    if (
      next?.kind === 'move' &&
      next.trackDelta !== 0 &&
      limitedTrackDelta(
        visibleTracks.get(),
        group.filter(item => optionsOf(item).trackChangeable),
        next.trackDelta,
      ) !== next.trackDelta
    ) {
      return { ...next, trackDelta: 0 };
    }
    return next;
  }

  // The format takes whole times, and Items and steps can have fractions.
  const formatTime = (at: number): string => timeModel.format(Math.trunc(at));

  let draft: Draft<TItem> | null = null;
  const hooks = new Set<BeforeCommitHook<TItem>>();

  /** Where a Transaction came from: what `transact` was given, or else the Command that runs. */
  function aboutOf(meta: TransactionMeta): Pick<Transaction<TItem>, 'source' | 'command' | 'meta'> {
    const command = meta.command ?? activeCall?.command;
    return {
      source: meta.source ?? activeCall?.source ?? 'api',
      ...(command !== undefined && { command }),
      ...(meta.meta !== undefined && { meta: meta.meta }),
    };
  }

  /** Runs the `beforeCommit` hooks in rounds, until a round changes nothing. */
  function runHooks(
    current: Draft<TItem>,
    about: Pick<Transaction<TItem>, 'source' | 'command' | 'meta'>,
    preview: boolean,
  ): void {
    const list = [...config.get().hooks, ...hooks];
    if (list.length === 0) {
      return;
    }
    const context: BeforeCommitContext<TItem> = { ...about, edit: current.writer.diff(), preview, timeline };
    for (let round = 0; !current.aborted(); round++) {
      if (round === MAX_HOOK_ROUNDS) {
        throw new TimelinedError(
          'too-many-rounds',
          `The beforeCommit hooks still changed records after ${MAX_HOOK_ROUNDS} rounds.`,
        );
      }
      current.startRound();
      for (const hook of list) {
        // A hook that an earlier one removed does not run any more.
        if (hooks.has(hook) || new Set(config.get().hooks).has(hook)) {
          hook(current.writer, context);
        }
        if (current.aborted()) {
          return;
        }
      }
      if (!current.roundChanged()) {
        return;
      }
    }
  }
  /** Runs `use` with a draft of these records, which a `transact` inside it joins. */
  function withDraft<TResult>(
    baseItems: ReadonlyMap<string, TItem>,
    baseTracks: ReadonlyMap<string, AnyTrack>,
    parts: DraftContext<TItem>['splitParts'],
    use: (current: Draft<TItem>) => TResult,
  ): TResult {
    const outer = draft;
    try {
      const current = createDraft(baseItems, baseTracks, {
        // The index is of the displayed Items. While the owner of controlled Items has not passed the last change
        // back, the base is the reported Items, which the index does not have.
        queryBase: (trackId, start, end) =>
          baseItems === items.get()
            ? rangeIndex.query(trackId, start, end)
            : [...baseItems.values()].filter(
                item => item.trackId === trackId && item.start <= end && item.start + (item.duration ?? 0) >= start,
              ),
        splitParts: parts,
      });
      draft = current;
      return use(current);
    } finally {
      draft = outer;
    }
  }

  /**
   * What the commit of a Gesture would change, from a draft that is thrown away. The hooks run on it unless
   * `withHooks` is false. An added Item gets an id of the Preview from the Item that was cut, so it keeps it while the
   * Gesture moves the cut.
   */
  function previewOf(current: Gesture, withHooks: boolean): Pick<Transaction<TItem>, 'items' | 'tracks'> | null {
    const all = items.get();
    // By the Item that is cut and the count of its cuts, so the part keeps its id while the Gesture moves the cut.
    const cuts = new Map<string, number>();
    const previewId = (source: TItem): string => {
      let id: string;
      do {
        const count = (cuts.get(source.id) ?? 0) + 1;
        cuts.set(source.id, count);
        id = `preview:${source.id}:${count}`;
      } while (all.has(id));
      return id;
    };
    const about = { source: 'user', command: current.kind } as const;
    // On the same base as the commit, which for controlled Items is what was last reported to the owner.
    return withDraft(
      reportedItems.get() ?? all,
      reportedTracks.get() ?? tracks.get(),
      (item, at) => splitParts(item, at, previewId(item)),
      draftOfPreview => {
        for (const id of current.ids) {
          const item = all.get(id);
          if (item) {
            draftOfPreview.writer.updateItem(
              id,
              changed(visibleTracks.get(), item, changeFor(item, current)) as Partial<Omit<TItem, 'id'>>,
            );
          }
        }
        if (withHooks) {
          runHooks(draftOfPreview, about, true);
        }
        return draftOfPreview.finishDiff();
      },
    );
  }

  // The Command that runs, for the source and the name of its Transactions.
  let activeCall: { source: TransactionSource; command: string } | null = null;

  const reportedItems = createReported<ReadonlyMap<string, TItem>>();
  const reportedTracks = createReported<ReadonlyMap<string, AnyTrack>>();

  const baseline: { [TName in keyof BaselineCommands]: CommandDef<BaselineCommands[TName], TItem> } = {
    select: {
      run(_, { ids }) {
        selectOnly(ids);
      },
    },
    clearSelection: {
      run() {
        anchor = null;
        setSelection({ kind: 'item', ids: [] });
      },
    },
    selectAll: {
      run() {
        anchor = null;
        setSelection({ kind: 'item', ids: selectable([...items.get().keys()]) });
      },
    },
    toggleSelection: {
      run() {
        const id = focus.get()?.id;
        const { ids } = selection.get();
        if (id === undefined || selectable([id]).length === 0) {
          return false;
        }
        if (ids.includes(id)) {
          setSelection({ kind: 'item', ids: ids.filter(other => other !== id) });
        } else {
          anchor = { id, range: [id] };
          setSelection({ kind: 'item', ids: [...ids, id] });
        }
        return true;
      },
    },
    selectRange: {
      run(_, { to = focus.get()?.id }) {
        const target = to === undefined ? undefined : items.get().get(to);
        if (!target) {
          return false;
        }
        if (!anchor) {
          selectOnly([target.id]);
          return true;
        }
        // An anchor that is gone, for example removed, gives way to the target, and the Selection stays.
        const from = items.get().get(anchor.id) ?? target;
        const before = new Set(anchor.range);
        const range = rangeOf(from, target);
        anchor = { id: from.id, range };
        const kept = selection.get().ids.filter(id => !before.has(id));
        setSelection({ kind: 'item', ids: [...new Set([...kept, ...range])] });
        return true;
      },
    },
    remove: {
      run() {
        const removable = selectedItems().filter(item => optionsOf(item).removable && optionsOf(item).selectable);
        timeline.transact(tx => {
          for (const { id } of removable) {
            tx.removeItem(id);
          }
        });
      },
    },
    move: {
      run(_, { delta = 0, trackDelta = 0 }) {
        checkFinite('The delta of a move', delta);
        checkInteger('The Track delta of a move', trackDelta);
        return runChange({ kind: 'move', delta, trackDelta }) !== false;
      },
    },
    grab: {
      run(_, { part = 'item' }) {
        // A grab moves or resizes as the Commands of the same name do: without them, as without editing, none.
        if (!((part === 'item' ? 'move' : 'resize') in timeline.commands)) {
          return false;
        }
        const change: GestureChange =
          part === 'item' ? { kind: 'move', delta: 0, trackDelta: 0 } : { kind: 'resize', edge: part, delta: 0 };
        const focused = focus.get()?.id;
        const { ids } = selection.get();
        // The grab is about the Item with the Focus, as a drag is about the Item under the pointer.
        const grabbed = selectable(focused !== undefined && !ids.includes(focused) ? [focused] : ids);
        const all = items.get();
        // Nothing changes, not even the Selection, when no grabbed Item can take the change.
        const canGrab = grabbed.some(id => {
          const item = all.get(id);
          return item !== undefined && canChange(item, change);
        });
        if (!canGrab) {
          return false;
        }
        const before = selection.get();
        const switched = grab.get() !== null;
        batch(() => {
          setSelection({ kind: 'item', ids: [...grabbed] });
          // One Gesture cannot move and resize, so the part grabbed before is committed.
          if (switched) {
            timeline.commitGesture();
          } else {
            // A Gesture of a drag or of the app is not part of the grab, and a rejected grab must not keep it.
            timeline.setGesture(null);
          }
          grabPart.set(part);
          changeGesture(change);
          if (!gesture.get()) {
            grabPart.set(null);
            setSelection(before);
          }
        });
        if (!grab.get()) {
          return false;
        }
        atLimit = false;
        announceGrab(switched ? 'part' : 'grab');
        return true;
      },
    },
    grabStep: {
      run({ view }, { direction, large = false }) {
        const current = gesture.get();
        if (!(current && grab.get())) {
          return false;
        }
        const next = steppedGesture(current, direction, large, view);
        if (next) {
          changeGesture(next);
        }
        const after = gesture.get();
        // The Gesture keeps its object when nothing changed.
        if (after === current) {
          if (!atLimit) {
            announce('limit', undefined);
          }
          atLimit = true;
        } else {
          atLimit = false;
          announceGrab('step', after?.kind === 'move' && after.trackDelta !== 0);
        }
        return true;
      },
    },
    drop: {
      run() {
        const current = gesture.get();
        if (!(current && grab.get())) {
          return false;
        }
        const group = groupOf(current);
        const at = grabbedTime(current, false);
        const changes = current.delta !== 0 || (current.kind === 'move' && current.trackDelta !== 0);
        // A change that a beforeCommit hook stopped is said as a cancel: the Items are where they were.
        if (!timeline.commitGesture() && changes && at !== null) {
          announce('cancel', { time: at, formatted: formatTime(at) });
        } else {
          announce('drop', { items: group });
        }
        return true;
      },
    },
    nudge: {
      run({ view }, { direction, large = false }) {
        const group = groupFor({ kind: 'move', delta: 0, trackDelta: 0 });
        const focused = focus.get()?.id;
        const reference = group.find(item => item.id === focused) ?? group[0];
        if (!reference) {
          return false;
        }
        const to = keyStepFrom(view, reference.start, direction, large);
        const done = runChange({ kind: 'move', delta: to - reference.start, trackDelta: 0 });
        // Said from the Transaction and not from the Items, which an owner of controlled Items passes back later.
        const moved = done ? done.items.updated[reference.id] : undefined;
        if (moved && moved[1].start !== moved[0].start) {
          const at = moved[1].start;
          const trackIndex = visibleTracks.get().findIndex(visibleTrack => visibleTrack.trackId === reference.trackId);
          announce('step', {
            items: group,
            part: 'item',
            time: at,
            formatted: formatTime(at),
            trackIndex,
            trackChanged: false,
          });
        } else {
          announce('limit', undefined);
        }
        return true;
      },
    },
    resize: {
      run(_, { edge, delta }) {
        checkFinite('The delta of a resize', delta);
        return runChange({ kind: 'resize', edge, delta }) !== false;
      },
    },
    split: {
      run(_, { at = timeline.now() }) {
        checkFinite('The time of a split', at);
        const inside = (cut: number) => (item: TItem) =>
          item.duration !== undefined && item.start < cut && cut < item.start + item.duration;
        const group = selectedItems().filter(
          item => inside(at)(item) && optionsOf(item).splittable && optionsOf(item).selectable,
        );
        if (group.length === 0) {
          return false;
        }
        const next = constrained(constraintList(), { kind: 'split', at, items: group }, { timeline });
        batch(() => {
          gesture.set(null);
          if (next) {
            splitItems(group.filter(inside(next.at)), next.at);
          }
        });
        return true;
      },
    },
    cancel: {
      run() {
        const current = gesture.get();
        if (!current) {
          return false;
        }
        const grabbed = grab.get() !== null;
        const at = grabbedTime(current, false);
        gesture.set(null);
        if (grabbed && at !== null) {
          announce('cancel', { time: at, formatted: formatTime(at) });
        }
        return true;
      },
    },
    focus: {
      run(_, { id }) {
        setFocus(id);
      },
    },
    focusNext: {
      run(_, { direction, select = true, extend = false }) {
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
            // The Selection changes only with the selection Plugin, which has these Commands.
            if (extend && 'selectRange' in timeline.commands) {
              timeline.commands.selectRange({ to: next.id });
            } else if (select && !extend && 'select' in timeline.commands) {
              selectOnly([next.id]);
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
  /** The Commands of a default Plugin, by name, from the Commands of the core. */
  const pick = (...names: (keyof BaselineCommands)[]): Partial<CommandDefs<TItem>> =>
    Object.fromEntries(names.map(name => [name, baseline[name]])) as Partial<CommandDefs<TItem>>;
  // The behavior of the core, by feature. An app leaves one out, or puts its own in its place, with `plugins`.
  // The casts: the defaults read only the fields of the loose Item type.
  const defaultPlugins: readonly Plugin<TItem>[] = [
    {
      name: 'selection',
      commands: pick('select', 'clearSelection', 'selectAll', 'toggleSelection', 'selectRange'),
      bindings: selectionBindings,
    },
    { name: 'focus', commands: pick('focus', 'focusNext'), bindings: focusBindings },
    {
      name: 'editing',
      commands: pick('move', 'resize', 'nudge', 'split', 'remove', 'cancel'),
      bindings: editingBindings,
      constraints: defaultConstraints as unknown as readonly Constraint<TItem>[],
    },
    // `cancel` in both, so Escape ends a grab and a drag with either of them.
    { name: 'grab', commands: pick('grab', 'grabStep', 'drop', 'cancel'), bindings: grabBindings },
    { name: 'playback', commands: pick('seek', 'play', 'pause', 'togglePlay'), bindings: playbackBindings },
    { name: 'snapping', snapSources: defaultSnapSources as unknown as readonly SnapSource<TItem>[] },
  ];
  // Each call of `use`, so its remover removes its own entry, also when the same Plugin was added twice.
  const addedEntries: { plugin: Plugin<TItem> }[] = [];
  // What the config is made from. `added` are the Plugins of `use`.
  const configInputs = atom<{ options: TimelineOptions<TItem>; added: readonly Plugin<TItem>[] }>({
    options,
    added: [],
  });
  // The last config, kept while its Plugins and its options are the same objects, as when a component passes a new
  // `plugins` function with the same Plugins in every render.
  let lastConfig: { config: TimelineConfig<TItem>; options: TimelineOptions<TItem> } | null = null;
  const config = computed(() => {
    const { options: current, added } = configInputs.get();
    const plugins = pluginList(defaultPlugins, current.plugins, added);
    const same =
      lastConfig !== null &&
      plugins.length === lastConfig.config.plugins.length &&
      plugins.every((plugin, index) => plugin === lastConfig?.config.plugins[index]) &&
      configKeys.every(key => key === 'plugins' || current[key] === lastConfig?.options[key]);
    if (!(same && lastConfig)) {
      lastConfig = { config: resolveConfig(plugins, current), options: current };
    }
    return lastConfig.config;
  });

  /** Changes what the config is made from, after a check of the list of Plugins, so a mistake changes nothing. */
  function setConfigInputs(next: { options: TimelineOptions<TItem>; added: readonly Plugin<TItem>[] }): void {
    pluginList(defaultPlugins, next.options.plugins, next.added);
    configInputs.set(next);
  }

  // The Plugins whose setup ran, with what undoes it, while the Timeline is mounted. By object: a new Plugin object
  // is set up again, so make Plugins once, outside of a render. Each owner, such as a component, mounts the Timeline
  // once, and the setups are undone when the last one unmounts.
  let mounted: Map<Plugin<TItem>, (() => void) | undefined> | null = null;
  let mounts = 0;

  /** Runs the setup of the Plugins that came, and undoes it for the ones that went. */
  function syncSetups(): void {
    if (!mounted) {
      return;
    }
    const current = new Set(config.get().plugins);
    for (const [plugin, undo] of [...mounted].reverse()) {
      if (!current.has(plugin)) {
        mounted.delete(plugin);
        callSafely(() => undo?.());
      }
    }
    for (const plugin of current) {
      if (!mounted.has(plugin)) {
        // Marked before the setup runs, so a setup that changes the Plugins does not run again.
        mounted.set(plugin, undefined);
        callSafely(() => {
          const undo = plugin.setup?.(timeline) ?? undefined;
          if (mounted?.has(plugin)) {
            mounted.set(plugin, undo);
          } else {
            undo?.();
          }
        });
      }
    }
  }

  const timeline: TimelineInstance<TItem> = {
    // The cast: the same config, read with the loose Item type.
    state: {
      items,
      tracks,
      visibleTracks,
      selection,
      focus,
      gesture,
      grab,
      previews,
      previewRemoved,
      time,
      playing,
      config: config as unknown as Readable<TimelineConfig>,
    },
    isTransacting() {
      return draft !== null;
    },
    transact(write, meta = {}) {
      if (draft) {
        write(draft.writer);
        return null;
      }
      const baseItems = reportedItems.get() ?? items.get();
      const baseTracks = reportedTracks.get() ?? tracks.get();
      const about = aboutOf(meta);
      const result = withDraft(baseItems, baseTracks, splitParts, current => {
        write(current.writer);
        // A diff from a history or from another copy of the document is complete already.
        if (about.source !== 'history' && about.source !== 'remote') {
          runHooks(current, about, false);
        }
        return current.finish();
      });
      if (!result) {
        return null;
      }
      const { items: nextItems, tracks: nextTracks } = result;
      const transaction: Transaction<TItem> = {
        id: options.createId ? options.createId({ kind: 'transaction' }) : randomId(),
        ...about,
        ...result.transaction,
      };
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
          const before = items.get();
          items.set(nextItems);
          pruneSelection(before);
        }
        if (tracksChanged && options.tracks === undefined) {
          tracks.set(nextTracks);
        }
      });
      // Outside the Command that runs, so a Transaction of the app in a callback is not labeled as one of its own.
      const call = activeCall;
      activeCall = null;
      try {
        if (itemsChanged) {
          callSafely(() => options.onItemsChange?.([...nextItems.values()], transaction));
        }
        if (tracksChanged) {
          callSafely(() => options.onTracksChange?.([...nextTracks.values()], transaction));
        }
        emitter.emit('transaction', transaction);
      } finally {
        activeCall = call;
      }
      return transaction;
    },
    setOptions(next) {
      // Only a new array: an adapter passes the same one again after every render.
      if (next.items !== options.items) {
        next.items?.forEach(checkItem);
      }
      if (next.tracks !== options.tracks) {
        next.tracks?.forEach(checkTrackOrder);
      }
      const previous = options;
      const changesConfig = configKeys.some(key => key in next && next[key] !== options[key]);
      const merged = { ...options, ...next };
      if (changesConfig) {
        setConfigInputs({ ...configInputs.get(), options: merged });
      }
      options = merged;
      if (changesConfig) {
        syncSetups();
      }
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
          const before = items.get();
          rangeIndex.apply(diffOf(before, nextItems), nextItems.values());
          items.set(nextItems);
          pruneSelection(before);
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
    getSnapSources: () => config.get().snapSources,
    getBindings: () => config.get().bindings,
    run(call, view = null) {
      // The cast: the registry holds a definition per name, and the call pairs a name with the argument of that name.
      const def = config.get().commands[call.command] as CommandDef<unknown, TItem> | undefined;
      if (!def) {
        throw new TimelinedError('unknown-command', `The Command "${call.command}" is not registered.`);
      }
      const outer = activeCall;
      // The outer Command names the Transactions of the Commands it runs.
      activeCall ??= { source: view ? 'user' : 'api', command: call.command };
      try {
        return def.run({ timeline, view }, call.args) !== false;
      } finally {
        activeCall = outer;
      }
    },
    // The cast: a function for each Command that the config has, by name, which runs it.
    commands: new Proxy({} as Record<string, (args?: unknown) => boolean>, {
      get: (_, command) =>
        typeof command === 'string' && Object.hasOwn(config.get().commands, command)
          ? (args?: unknown) => timeline.run({ command, args } as CommandCall)
          : undefined,
      has: (_, command) => typeof command === 'string' && Object.hasOwn(config.get().commands, command),
      ownKeys: () => Object.keys(config.get().commands),
      getOwnPropertyDescriptor: (_, command) =>
        typeof command === 'string' && Object.hasOwn(config.get().commands, command)
          ? {
              configurable: true,
              enumerable: true,
              value: (args?: unknown) => timeline.run({ command, args } as CommandCall),
            }
          : undefined,
    }) as unknown as CommandFunctions,
    use(plugin) {
      const entry = { plugin };
      setConfigInputs({ ...configInputs.get(), added: [...configInputs.get().added, plugin] });
      addedEntries.push(entry);
      syncSetups();
      return () => {
        const index = addedEntries.indexOf(entry);
        if (index === -1) {
          return;
        }
        addedEntries.splice(index, 1);
        configInputs.set({ ...configInputs.get(), added: addedEntries.map(({ plugin: added }) => added) });
        syncSetups();
      };
    },
    mount() {
      mounts += 1;
      if (mounts === 1) {
        mounted = new Map();
        syncSetups();
      }
      let done = false;
      return () => {
        if (done) {
          return;
        }
        done = true;
        mounts -= 1;
        if (mounts > 0) {
          return;
        }
        const undos = [...(mounted ?? [])].reverse();
        mounted = null;
        for (const [, undo] of undos) {
          callSafely(() => undo?.());
        }
      };
    },
    setGesture(change) {
      batch(() => {
        // A Gesture of the app or a drag is not a grab.
        grabPart.set(null);
        changeGesture(change);
      });
    },
    apply(diff, meta) {
      return timeline.transact(tx => {
        // Records are put before any is removed: an Item can go to a Track that comes back, and Items move away from a
        // Track before it is removed.
        putChanges(
          diff.tracks,
          id => tx.getTrack(id),
          track => tx.putTrack(track),
        );
        putChanges(
          diff.items,
          id => tx.getItem(id),
          item => tx.putItem(item),
        );
        removeChanges(diff.items, id => tx.removeItem(id));
        removeChanges(diff.tracks, id => tx.removeTrack(id));
      }, meta);
    },
    beforeCommit(hook) {
      hooks.add(hook);
      return () => {
        hooks.delete(hook);
      };
    },
    commitGesture(meta) {
      const current = gesture.get();
      if (!current) {
        return null;
      }
      const all = items.get();
      let transaction: Transaction<TItem> | null = null;
      batch(() => {
        gesture.set(null);
        transaction = makeChange(
          current,
          current.ids.flatMap(id => all.get(id) ?? []),
          meta,
        );
      });
      return transaction;
    },
    getItem: id => items.get().get(id),
    getItemOptions(id) {
      const item = items.get().get(id);
      if (!item) {
        throw new TimelinedError('unknown-item', `The Item "${id}" does not exist.`);
      }
      return optionsOf(item);
    },
  };
  return timeline;
}
