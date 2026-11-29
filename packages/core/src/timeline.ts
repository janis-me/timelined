import { defaultMessages, type Messages } from './announcements';
import type { Binding } from './bindings';
import { changed, takesChange } from './change';
import { checkAtMost, checkFinite, checkInteger, checkItem } from './check';
import { type Clock, createClock, followClock } from './clock';
import type { CommandCall, CommandDef, CommandFunctions } from './commands';
import { type Constraint, constrained, limitedTrackDelta } from './constraints';
import { createReported } from './controlled';
import { createEmitter } from './emitter';
import { TimelinedError } from './errors';
import { defaultPlugins as builtInPlugins } from './features/defaults';
import { defaultSelectionRange } from './features/selection';
import { type CreateIdContext, randomId } from './ids';
import {
  type ItemOptions,
  type ItemTypeDef,
  itemTypeOf,
  type PartialItemOptions,
  resolveItemOptions,
} from './item-options';
import { byOrder, checkTrackOrder, type OrderKey, orderAfter, orderBetween } from './order';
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
import type { SnapSource } from './snapping';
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

/** A change to show before it commits: what `setPreview` takes. */
export interface PreviewRequest<TItem extends AnyItem = AnyItem> {
  /** The Items it is about. They stay on the page while it is shown, and a change to one of them ends it. */
  readonly ids: readonly string[];
  /** Writes the change, as the function of `transact` does: on a draft for the Preview, and again to commit. */
  write(tx: TransactionWriter<TItem>): void;
  /** For the Transaction of the commit, and for the hooks of the Preview. */
  readonly meta?: TransactionMeta | undefined;
}

/**
 * A change shown before it commits: the request it was made from, and what its commit would do. `items` has each
 * Item that it would change or add, as it would leave it, by id, and each Item of `ids`. `removed` has the ids of the
 * Items that it would remove.
 */
export interface Preview<TItem extends AnyItem = AnyItem> extends PreviewRequest<TItem> {
  readonly items: ReadonlyMap<string, TItem>;
  readonly removed: ReadonlySet<string>;
}

/** What a draft of a request gives: its diff with the hooks, and whether the write alone changes anything. */
interface PreviewResult<TItem extends AnyItem> {
  diff: Pick<Transaction<TItem>, 'items' | 'tracks'> | null;
  changes: boolean;
}

/** An error of the write of a request, which goes to the caller of `setPreview`, unlike an error of a hook. */
class WriteFailed extends Error {}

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
     * The Preview: the change of `setPreview`, or of the Gesture, and what its commit would do, made in the call that
     * changes it or its Items. The `beforeCommit` hooks run for it, so it shows what they write too. An added Item has
     * an id of the Preview, which stays while the change changes; the commit gives it one from `createId`. When a hook
     * throws, the error goes to `onError` and the last Preview that worked stays. `null` without a change to show.
     */
    readonly preview: Readable<Preview<TItem> | null>;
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
  /** The Clock that the Timeline plays with, which the playback Commands move. */
  readonly clock: Clock;
  /**
   * Replaces the Selection. The same ids keep the object, so nothing that reads it updates. It ends the Gesture, which
   * is about the selected Items. An id that is not an Item yet stays: an app can select an Item it just added while
   * the owner of controlled Items has not passed it back, and the next change of the Items drops ids that are still
   * missing. Whether an Item may be selected is up to the Plugin that selects, as the selection Plugin leaves out the
   * ones whose options say they are not `selectable`.
   */
  setSelection(selection: Selection): void;
  /** Moves the Focus to an Item, or takes it away with `null`. Throws for an Item that does not exist. */
  setFocus(id: string | null): void;
  /**
   * Emits the text of a message for screen readers as the `announce` event, from the `messages` option or else
   * `defaultMessages`. A message that gives an empty text emits nothing.
   */
  announce<TName extends keyof Messages>(name: TName, context: Parameters<Messages<TItem>[TName]>[0]): void;
  /** The exact current time, in the unit of the TimeModel, with fractions. */
  now(): number;
  /**
   * Starts the Gesture, or changes the one in progress: what an input such as a drag would do to the selected Items.
   * No Item changes until `commitGesture`. `null` ends the Gesture without a change, as the `cancel` Command does.
   * There is no Gesture without a Selection, and a change of the Selection ends it. With `grab`, it is a Gesture of
   * the grab mode for that part, and `state.grab` has it until the Gesture ends. A call without it is no grab.
   */
  setGesture(change: GestureChange | null, options?: { grab?: GrabPart | undefined }): void;
  /**
   * Makes a change to the selected Items at once, after the Constraints, as the commit of a Gesture with it would: the
   * selected Items that can take it change as a group. It ends the Gesture in progress. Returns the Transaction, `null`
   * when a Constraint or a hook stopped the change or it changes nothing, or `false` when no selected Item can take it.
   * The move and resize Commands are made of it.
   */
  commitChange(change: GestureChange): Transaction<TItem> | null | false;
  /**
   * Ends the Gesture and makes its change, in one Transaction. Returns it, or `null` when nothing changed.
   * It writes the Items itself, so a `move` Command of the app is not run for it: Commands are the entries for keys
   * and code. A rule for every edit, such as a ripple, goes in a `beforeCommit` hook, which runs for a drag, for keys
   * and for the Preview.
   */
  commitGesture(meta?: TransactionMeta): Transaction<TItem> | null;
  /**
   * Shows a change before it commits, in `state.preview`, or ends the one shown with `null`. Nothing changes until
   * `commitPreview`. The core runs `write` at once on a draft, with the `beforeCommit` hooks; an error of `write` throws
   * here and the Preview before stays. The Preview ends by itself when a Transaction or the owner of controlled Items
   * removes one of its Items or changes its start, duration or Track. A change of another field shows in it. A Gesture keeps the `write` it passed last, and goes on only while the Preview has it.
   */
  setPreview(request: PreviewRequest<TItem> | null): void;
  /**
   * Ends the Preview and commits its change, by running its `write` as one Transaction on the Items as they are then.
   * Returns it, or `null` without a Preview or when it changes nothing.
   */
  commitPreview(meta?: TransactionMeta): Transaction<TItem> | null;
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

/**
 * Whether an Item moved away from where it was: it is gone, or its start, duration or Track changed. What a Constraint
 * saw of a change is its place, so a change of another field leaves a Preview on, which shows the new value. An id
 * that was no Item before has not moved.
 */
function movedAway(before: AnyItem | undefined, after: AnyItem | undefined): boolean {
  if (before === undefined) {
    return false;
  }
  return (
    after === undefined ||
    after.start !== before.start ||
    after.duration !== before.duration ||
    after.trackId !== before.trackId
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

/**
 * The Tracks, where each one without an order key gets one after the highest key of its siblings so far, and below the
 * key of the next sibling that has one. When that next key is not above, it gets one after every key of its siblings,
 * so no two siblings share a key.
 */
function withOrder(tracks: readonly AnyTrack[]): AnyTrack[] {
  const highest = new Map<string | undefined, OrderKey>();
  return tracks.map((track, index) => {
    const last = highest.get(track.parentId);
    let order = track.order;
    if (order === undefined) {
      const next = tracks
        .slice(index + 1)
        .find(other => other.parentId === track.parentId && other.order !== undefined);
      order =
        next?.order !== undefined && (last === undefined || next.order > last)
          ? orderBetween(last, next.order)
          : orderAfter([last, ...tracks.filter(other => other.parentId === track.parentId).map(other => other.order)]);
    }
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
  // The change to show, from `setPreview` or the Gesture.
  const pending = atom<PreviewRequest<TItem> | null>(null);
  const preview = atom<Preview<TItem> | null>(null);
  // What the Preview was made from, so a call that changes none of it does not run the hooks again.
  let previewInputs: readonly unknown[] = [];
  // Whether the write of the Preview changes anything, so a commit of nothing commits nothing.
  let previewChanges = false;

  /** The request of a Gesture: its change, to its Items as the base has them. */
  function requestOf(current: Gesture): PreviewRequest<TItem> {
    return {
      ids: current.ids,
      write: tx => {
        for (const id of current.ids) {
          const item = tx.getItem(id);
          if (item) {
            tx.updateItem(
              id,
              changed(visibleTracks.get(), item, changeFor(item, current)) as Partial<Omit<TItem, 'id'>>,
            );
          }
        }
      },
      meta: { source: 'user', command: current.kind },
    };
  }

  /** Sets the Gesture, and the change to show with it. */
  function setGestureState(next: Gesture | null): void {
    gesture.set(next);
    pending.set(next ? requestOf(next) : null);
  }
  // What threw last for which Items, so a broken hook is reported once for a drag and not in every frame of it.
  let failed: { ids: readonly string[]; message: string } | null = null;

  /**
   * Makes the Preview again when the Gesture or what it is made from changed. Called in a batch with each change of
   * them, so that nothing reads a new Gesture with an old Preview. An error goes to `onError`, and the last Preview
   * that worked stays.
   */
  function refreshPreview(strict = false): void {
    const request = pending.get();
    if (!request) {
      previewInputs = [];
      previewChanges = false;
      failed = null;
      preview.set(null);
      return;
    }
    const base = reportedItems.get() ?? items.get();
    const inputs = [request, base, reportedTracks.get() ?? tracks.get(), visibleTracks.get(), config.get()];
    if (inputs.every((input, index) => input === previewInputs[index])) {
      return;
    }
    const inputsBefore = previewInputs;
    previewInputs = inputs;
    let result: PreviewResult<TItem>;
    try {
      result = previewOf(request, true);
    } catch (error) {
      if (error instanceof WriteFailed && strict) {
        previewInputs = inputsBefore;
        throw error.cause;
      }
      report(request, error instanceof WriteFailed ? error.cause : error);
      const last = preview.get();
      if (last) {
        // The Items of the last Preview that worked, with the latest request, so its Gesture still knows it as its own.
        previewChanges = withoutHooks(request).changes;
        preview.set({ ...request, items: last.items, removed: last.removed });
        return;
      }
      // No Preview worked yet for this change, so it shows the change alone, and a drag still moves its Items.
      result = withoutHooks(request);
    }
    // A hook that changed the request made the Preview of the new one already, which this must not overwrite.
    if (pending.get() === request) {
      previewChanges = result.changes;
      preview.set(previewFrom(request, base, result.diff));
    }
  }

  /**
   * The change of a request without the hooks. A write that throws counts as a change, so its commit runs and throws
   * to its caller.
   */
  function withoutHooks(request: PreviewRequest<TItem>): PreviewResult<TItem> {
    try {
      return previewOf(request, false);
    } catch {
      return { diff: null, changes: true };
    }
  }

  function previewFrom(
    request: PreviewRequest<TItem>,
    base: ReadonlyMap<string, TItem>,
    diff: PreviewResult<TItem>['diff'],
  ): Preview<TItem> {
    if (!diff) {
      return { ...request, items: new Map(), removed: new Set() };
    }
    const { updated, added, removed } = diff.items;
    // Every Item of the request is in it, also one that does not change, so it is where the change shows it.
    const ofRequest = request.ids.flatMap((id): [string, TItem][] => {
      const item = updated[id]?.[1] ?? base.get(id);
      return item && !(id in removed) ? [[id, item]] : [];
    });
    return {
      ...request,
      items: new Map([
        ...ofRequest,
        ...Object.entries(updated).map(([id, [, to]]): [string, TItem] => [id, to]),
        ...Object.entries(added),
      ]),
      removed: new Set(Object.keys(removed)),
    };
  }

  /** Reports an error of a Preview once for the same Items, and not in every frame of a drag. */
  function report(request: PreviewRequest<TItem>, error: unknown): void {
    const message = String(error);
    if (!(failed && failed.message === message && sameIds(failed.ids, request.ids))) {
      failed = { ids: request.ids, message };
      callSafely(() => {
        throw error;
      });
    }
  }

  // An equal Selection keeps its object, so nothing that reads it updates.
  function setSelection(next: Selection): void {
    const current = selection.get();
    if (current.kind !== next.kind || !sameIds(current.ids, next.ids)) {
      batch(() => {
        selection.set(next);
        // A Gesture is about the selected Items. A change of setPreview is not.
        if (gesture.get()) {
          setGestureState(null);
        }
        refreshPreview();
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
    // The values and not the objects, because an owner of controlled Items may pass new objects on every render.
    endPreviewOf(pendingIds => pendingIds.some(id => movedAway(before.get(id), all.get(id))));
  }

  /** Ends the change to show when one of its Items changed underneath it. */
  function endPreviewOf(changedOne: (ids: readonly string[]) => boolean): void {
    const request = pending.get();
    if (request && changedOne(request.ids)) {
      setGestureState(null);
    }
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

  /** The change for one Item of a group: an Item that may not change its Track moves in time only. */
  function changeFor(item: TItem, change: GestureChange): GestureChange {
    return change.kind === 'move' && change.trackDelta !== 0 && !optionsOf(item).trackChangeable
      ? { ...change, trackDelta: 0 }
      : change;
  }

  /** The selected Items that a change is about: the ones that the change can be made to. */
  function groupFor(change: GestureChange): TItem[] {
    const all = items.get();
    return selection
      .get()
      .ids.flatMap(id => all.get(id) ?? [])
      .filter(item => takesChange(item, optionsOf(item), change));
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
      for (const { id } of group) {
        // From the base of the Transaction, as the Preview has it: for controlled Items, what the owner was last told.
        const item = tx.getItem(id);
        if (item) {
          tx.updateItem(id, changed(visibleTracks.get(), item, changeFor(item, change)) as Partial<Omit<TItem, 'id'>>);
        }
      }
    }, meta);
  }

  function changeGesture(change: GestureChange | null): void {
    batch(() => {
      setGestureOf(change);
      refreshPreview();
    });
  }

  function setGestureOf(change: GestureChange | null): void {
    const group = change ? groupFor(change) : [];
    if (!change || group.length === 0) {
      setGestureState(null);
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
      setGestureState({ ...next, ids });
    }
  }

  function announce<TName extends keyof Messages>(name: TName, context: Parameters<Messages<TItem>[TName]>[0]): void {
    // The casts: each message gets the context of its own name.
    const message = (options.messages?.[name] ?? defaultMessages[name]) as (context: unknown) => string;
    const text = message(context);
    if (text) {
      emitter.emit('announce', { message: text });
    }
  }

  /**
   * Makes a change to the selected Items, after the Constraints. Returns the Transaction, `null` when nothing changed
   * because a Constraint or a `beforeCommit` hook stopped it, or `false` when no selected Item can take the change.
   */
  function commitChange(change: GestureChange): Transaction<TItem> | null | false {
    const group = groupFor(change);
    if (group.length === 0) {
      batch(() => {
        setGestureState(null);
        refreshPreview();
      });
      return false;
    }
    const next = constrainedChange(change, group);
    let transaction: Transaction<TItem> | null = null;
    batch(() => {
      // A Gesture shows what its commit would do, and that is no longer true after its Items changed.
      setGestureState(null);
      refreshPreview();
      if (next) {
        transaction = makeChange(next, group);
      }
    });
    return transaction;
  }

  function setFocus(id: string | null): void {
    if (id === null) {
      focus.set(null);
      return;
    }
    if (!items.get().has(id)) {
      throw new TimelinedError('unknown-item', `The Item "${id}" does not exist.`);
    }
    if (focus.get()?.id !== id) {
      focus.set({ kind: 'item', id });
    }
  }

  /** Runs code of the app. An error in it must not stop the Timeline. */
  function callSafely(run: () => void): void {
    try {
      outsideCall(run);
    } catch (error) {
      if (options.onError) {
        options.onError(error);
      } else {
        void Promise.reject(error);
      }
    }
  }

  const emitter = createEmitter<TimelineEvents<TItem>>(callSafely);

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

  /** The change after the Constraints, for the selected Items. `null` when one of them rejected it. */
  function constrainedChange(change: GestureChange, group: readonly TItem[]): GestureChange | null {
    const next = constrained(config.get().constraints, { ...change, items: group }, { timeline });
    if (next?.kind !== 'move' || next.trackDelta === 0) {
      return next;
    }
    // The Items that change Track stay on the Tracks as a group, also without the tracks Constraint or with one of the
    // app: no Item of the group moves alone.
    const trackDelta = limitedTrackDelta(
      visibleTracks.get(),
      group.filter(item => optionsOf(item).trackChangeable),
      next.trackDelta,
    );
    return trackDelta === next.trackDelta ? next : { ...next, trackDelta };
  }

  let draft: Draft<TItem> | null = null;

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
    forPreview: boolean,
  ): void {
    if (config.get().hooks.length === 0) {
      return;
    }
    const context: BeforeCommitContext<TItem> = {
      ...about,
      edit: current.writer.diff(),
      preview: forPreview,
      timeline,
    };
    for (let round = 0; !current.aborted(); round++) {
      if (round === MAX_HOOK_ROUNDS) {
        throw new TimelinedError(
          'too-many-rounds',
          `The beforeCommit hooks still changed records after ${MAX_HOOK_ROUNDS} rounds.`,
        );
      }
      current.startRound();
      // Read for each round, so a hook that a Plugin added during the Transaction runs from the next round on.
      for (const hook of config.get().hooks) {
        // A hook that an earlier one removed does not run any more.
        if (config.get().hooks.includes(hook)) {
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
   * What the commit of a request would change, from a draft that is thrown away. The hooks run on it unless `withHooks`
   * is false, and not for a write that changes nothing, as a commit of nothing runs none. An added Item gets an id of
   * the Preview from the Item that was cut, so it keeps it while the change moves the cut.
   */
  function previewOf(request: PreviewRequest<TItem>, withHooks: boolean): PreviewResult<TItem> {
    const all = items.get();
    // By the Item that is cut and the count of its cuts, so the part keeps its id while the change moves the cut.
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
    // On the same base as the commit, which for controlled Items is what was last reported to the owner.
    return withDraft(
      reportedItems.get() ?? all,
      reportedTracks.get() ?? tracks.get(),
      (item, at) => splitParts(item, at, previewId(item)),
      draftOfPreview => {
        try {
          request.write(draftOfPreview.writer);
        } catch (error) {
          throw new WriteFailed('The write of a Preview threw.', { cause: error });
        }
        const written = draftOfPreview.writer.diff();
        const changes = [written.items, written.tracks].some(
          diff =>
            Object.keys(diff.added).length + Object.keys(diff.updated).length + Object.keys(diff.removed).length > 0,
        );
        if (withHooks && changes) {
          runHooks(draftOfPreview, aboutOf(request.meta ?? {}), true);
        }
        return { diff: draftOfPreview.finishDiff(), changes };
      },
    );
  }

  // The Command that runs, for the source and the name of its Transactions.
  let activeCall: { source: TransactionSource; command: string } | null = null;

  /** Runs a listener of the app outside the Command that runs, so its Transactions are not labeled as the Command's. */
  function outsideCall(run: () => void): void {
    const call = activeCall;
    activeCall = null;
    try {
      run();
    } finally {
      activeCall = call;
    }
  }

  function isolated<T>(state: Readable<T>): Readable<T> {
    return { get: state.get, subscribe: listener => state.subscribe(value => outsideCall(() => listener(value))) };
  }

  // A change that the owner did not take leaves the base of the Preview, which then shows the Items as they are.
  const reportedItems = createReported<ReadonlyMap<string, TItem>>(() => batch(refreshPreview));
  const reportedTracks = createReported<ReadonlyMap<string, AnyTrack>>(() => batch(refreshPreview));

  // Each call of `use`, so its remover removes its own entry, also when the same Plugin was added twice.
  // Made once, so a default keeps its object, and with the range of the option as it is when a range is selected.
  // The casts: the defaults read only the fields of the loose Item type.
  const defaultPlugins = builtInPlugins({
    selectionRange: context =>
      options.selectionRange
        ? options.selectionRange(
            context as unknown as Parameters<NonNullable<TimelineOptions<TItem>['selectionRange']>>[0],
          )
        : defaultSelectionRange(context),
  }) as unknown as readonly Plugin<TItem>[];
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
    batch(() => {
      configInputs.set(next);
      refreshPreview();
    });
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
      // A setup before this one can unmount the Timeline or take this Plugin out.
      if (mounted && !mounted.has(plugin) && config.get().plugins.includes(plugin)) {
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
    // Each listener runs outside the Command that runs.
    state: {
      items: isolated(items),
      tracks: isolated(tracks),
      visibleTracks: isolated(visibleTracks),
      selection: isolated(selection),
      focus: isolated(focus),
      gesture: isolated(gesture),
      grab: isolated(grab),
      preview: isolated(preview),
      time: isolated(time),
      playing: isolated(playing),
      // The cast: the same config, read with the loose Item type.
      config: isolated(config as unknown as Readable<TimelineConfig>),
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
      const selectionBefore = selection.get();
      const { result, nextSelection } = withDraft(baseItems, baseTracks, splitParts, current => {
        write(current.writer);
        // A diff from a history or from another copy of the document is complete already.
        if (about.source !== 'history' && about.source !== 'remote') {
          runHooks(current, about, false);
        }
        const finished = current.finish();
        return { result: finished, nextSelection: current.aborted() ? null : current.selection() };
      });
      if (!result) {
        if (nextSelection) {
          setSelection(nextSelection);
        }
        return null;
      }
      // Before any state changes, so a `createId` that throws leaves everything as it was.
      const id = options.createId ? options.createId({ kind: 'transaction' }) : randomId();
      const { items: nextItems, tracks: nextTracks } = result;
      const itemsChanged = nextItems !== baseItems;
      const tracksChanged = nextTracks !== baseTracks;
      if (itemsChanged && options.items !== undefined) {
        reportedItems.set(nextItems);
      }
      if (tracksChanged && options.tracks !== undefined) {
        reportedTracks.set(nextTracks);
      }
      let selectionAfter = selectionBefore;
      batch(() => {
        if (nextSelection) {
          setSelection(nextSelection);
        }
        if (itemsChanged && options.items === undefined) {
          // Before the Items, so that nothing reads the new Items with the old index.
          rangeIndex.apply(result.transaction.items, nextItems.values());
          const before = items.get();
          items.set(nextItems);
          pruneSelection(before);
        }
        if (tracksChanged && options.tracks === undefined) {
          tracks.set(nextTracks);
        }
        // Also for controlled Items, which change only when the owner passes them back.
        const changedItems = result.transaction.items;
        endPreviewOf(pendingIds =>
          pendingIds.some(pendingId => {
            const update = changedItems.updated[pendingId];
            return pendingId in changedItems.removed || (update !== undefined && movedAway(update[0], update[1]));
          }),
        );
        refreshPreview();
        // Before the listeners of the state run, as one of them can change the Selection again.
        selectionAfter = selection.get();
      });
      const transaction: Transaction<TItem> = {
        id,
        ...about,
        ...result.transaction,
        selection: { before: selectionBefore, after: selectionAfter },
      };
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
      if (next.tracks !== options.tracks) {
        next.tracks?.forEach(checkTrackOrder);
      }
      const previous = options;
      const changesConfig = configKeys.some(key => key in next && next[key] !== options[key]);
      const merged = { ...options, ...next };
      const nextInputs = { ...configInputs.get(), options: merged };
      // Before anything changes, so a mistake in the list of Plugins changes nothing.
      if (changesConfig) {
        pluginList(defaultPlugins, nextInputs.options.plugins, nextInputs.added);
      }
      options = merged;
      // Passing records, changed or not, is the answer of the owner to what it was told.
      if ('items' in next) {
        reportedItems.clear();
      }
      if ('tracks' in next) {
        reportedTracks.clear();
      }
      // The config and the records in one batch, so the Preview is made once, from both.
      batch(() => {
        if (changesConfig) {
          configInputs.set(nextInputs);
        }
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
        refreshPreview();
      });
      // After the records, so the setups of new Plugins see the Items and Tracks of the same call.
      if (changesConfig) {
        syncSetups();
      }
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
        setConfigInputs({ ...configInputs.get(), added: addedEntries.map(({ plugin: added }) => added) });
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
    setGesture(change, gestureOptions = {}) {
      batch(() => {
        // A Gesture of the app or a drag is not a grab.
        grabPart.set(gestureOptions.grab ?? null);
        changeGesture(change);
      });
    },
    commitChange,
    setPreview(request) {
      const before = { pending: pending.get(), gesture: gesture.get() };
      batch(() => {
        // A change of the app or a Plugin is not a Gesture.
        gesture.set(null);
        pending.set(request);
        try {
          refreshPreview(true);
        } catch (error) {
          gesture.set(before.gesture);
          pending.set(before.pending);
          throw error;
        }
      });
    },
    commitPreview(meta) {
      const request = pending.get();
      if (!request) {
        return null;
      }
      const changes = previewChanges;
      let transaction: Transaction<TItem> | null = null;
      batch(() => {
        setGestureState(null);
        refreshPreview();
        if (changes) {
          transaction = timeline.transact(request.write, { ...request.meta, ...meta });
        }
      });
      return transaction;
    },
    clock,
    setSelection,
    setFocus,
    announce,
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

    commitGesture(meta) {
      const current = gesture.get();
      if (!current) {
        return null;
      }
      const all = items.get();
      let transaction: Transaction<TItem> | null = null;
      batch(() => {
        setGestureState(null);
        refreshPreview();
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
