import { diffOf, writeDiff } from './apply-diff';
import type { Binding, KeyMode } from './bindings';
import { checkAtMost, checkFinite, checkItem } from './check';
import { type Clock, createClock, followClock } from './clock';
import type { AnyCommands, CommandCall, CommandDef, CommandFunctions, NoCommands } from './commands';
import { createReported } from './controlled';
import { createEmitter } from './emitter';
import { TimelinedError } from './errors';
import { type CreateIdContext, randomId } from './ids';
import { type ItemOptions, type ItemTypeDef, type PartialItemOptions, resolveItemOptions } from './item-options';
import { checkTrackOrder } from './order';
import {
  type AnyPlugin,
  type BindableCommands,
  type CheckPlugins,
  type CommandsOf,
  configKeys,
  type ListOption,
  type ListOptions,
  pluginList,
  resolveConfig,
  sameConfigOption,
  type TimelineConfig,
} from './plugins';
import { createRangeIndex } from './range-index';
import { atom, batch, computed, type Readable } from './reactive';
import { type Focus, type Item, type Selection, type Track, touches, type VisibleTrack } from './records';
import type { Snap } from './snapping';
import { milliseconds, type TimeModel } from './time-model';
import { toVisibleTracks, withOrder } from './tracks';
import {
  createDraft,
  type Draft,
  type DraftContext,
  isEmptyDiff,
  type RecordsDiff,
  type Transaction,
  type TransactionMeta,
  type TransactionSource,
  type TransactionWriter,
} from './transaction';
import type { View } from './view';

/**
 * The options of `createTimeline` and `setOptions`. `TCommands` are the Commands that the `bindings` may name. It is
 * `AnyCommands` by default, so any Binding is allowed, while the Commands of a `TimelineInstance` are none by default.
 *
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
export interface TimelineOptions<TItem extends Item = Item, TCommands extends object = AnyCommands> {
  /**
   * The Items, controlled. An Item that did not change should stay the same object from one array to the next: only the
   * others are looked at again. Two Items with one id throw `duplicate-id`, here and in the other arrays of records.
   */
  items?: readonly TItem[] | undefined;
  /** The Items to start with when they are not controlled. Read once, when the Timeline is created. */
  defaultItems?: readonly TItem[] | undefined;
  /** Called with every Item after a Transaction that changed Items, controlled or not. */
  onItemsChange?(items: TItem[], transaction: Transaction<TItem>): void;
  /** The Tracks, controlled. */
  tracks?: readonly Track[] | undefined;
  /**
   * The Tracks to start with when they are not controlled. Read once, when the Timeline is created. A Track without an
   * order key gets one that keeps its place among its siblings.
   */
  defaultTracks?: readonly Track[] | undefined;
  /** Called with every Track after a Transaction that changed Tracks, controlled or not. */
  onTracksChange?(tracks: Track[], transaction: Transaction<TItem>): void;
  /** The Selection to start with. Read once, when the Timeline is created. */
  defaultSelection?: Selection | undefined;
  /**
   * The keys and their Commands. A list replaces the Bindings of the Plugins. A function gets them and returns the list
   * to use, which is the way to add to them. When two Bindings have the same key, the later one runs.
   */
  bindings?: ListOption<Binding<TCommands>>;
  /**
   * The lists of the Plugins, such as the Constraints, by name. The Timeline wins over the Plugins: first the entries
   * of each Plugin are merged in the order of the Plugins, where an entry with the key of an earlier one replaces it in
   * place, as a Plugin option such as `editingPlugin({ constraints })` gives them. Then a list here replaces that list,
   * and a function gets it and returns the list to use, which is the way to add to it or to replace an entry by its key.
   */
  lists?: ListOptions<TItem> | undefined;
  /** What may happen to every Item, unless its Track, its type or the Item itself says otherwise. */
  itemOptions?: PartialItemOptions | undefined;
  /** What the Items of each type share, by the name in `item.type`. An Item without a type has the type "default". */
  itemTypes?: Readonly<Record<string, ItemTypeDef<TItem>>> | undefined;
  /**
   * The Plugins of the Timeline, in order. A Timeline adds none by itself: without Plugins it renders, pans, zooms and
   * plays, and nothing can be selected or edited. `editorPreset()` gives the usual list. Make the Plugins once and pass
   * the same objects again: a new Plugin object is a new Plugin, whose setup runs again and whose state starts over.
   */
  plugins?: readonly AnyPlugin<TItem>[] | undefined;
  /**
   * Gives the id of a new Item that a Command makes, such as the right part of a split, and of every Transaction. A
   * random UUID without it. `context.source` is there only for an Item, so check `context.kind` first.
   */
  createId?(context: CreateIdContext<TItem>): string;
  /** The authority on the current time. A Clock that counts real time without it. Read once, when the Timeline is created. */
  clock?: Clock | undefined;
  /** The unit of every time. `milliseconds()` without it. Read once, when the Timeline is created. */
  timeModel?: TimeModel | undefined;
  /** Gets an error that a change callback or a listener of an event threw. Without it, the error surfaces as an unhandled rejection. */
  onError?: ((error: unknown) => void) | undefined;
}

/** The payload of each event, by name. */
export interface TimelineEvents<TItem extends Item = Item> {
  /** After a Transaction committed. */
  transaction: Transaction<TItem>;
  /** A text for screen readers about what keys did, such as a step of a grab. An adapter puts it in a live region. */
  announce: { message: string };
}

/** What a `beforeCommit` hook knows besides the writer. */
export interface BeforeCommitContext<TItem extends Item = Item>
  extends Pick<Transaction<TItem>, 'source' | 'command' | 'meta'> {
  /**
   * What the function of the Transaction changed, before any hook ran. A hook that reacts to an edit reads it here,
   * so it does not react to what hooks wrote, its own writes included. A hook that keeps records right whoever changed
   * them, such as one that moves the offset of an audio clip with a trim of its start, reads `tx.diff()` instead.
   */
  edit: Pick<Transaction<TItem>, 'items' | 'tracks'>;
  /**
   * True while the hook runs for a Preview: on a draft that is thrown away, again for each change of it, so in every
   * frame of a drag. A hook must only write into `tx`; one that also does something else, such as
   * a request, does it only when this is false.
   */
  preview: boolean;
  timeline: TimelineInstance<TItem>;
}

/** A hook of `beforeCommit`. It gets the writer of the Transaction, and what it is about. */
export type BeforeCommitHook<TItem extends Item = Item> = (
  tx: TransactionWriter<TItem>,
  context: BeforeCommitContext<TItem>,
) => void;

/** Hooks that still change records after this many rounds would never settle, so the Transaction throws. */
const MAX_HOOK_ROUNDS = 100;

/** A change to show before it commits: what `setPreview` takes. */
export interface PreviewRequest<TItem extends Item = Item> {
  /** The Items it is about. They stay on the page while it is shown, and a change to one of them ends it. */
  readonly ids: readonly string[];
  /** Writes the change, as the function of `transact` does: on a draft for the Preview, and again to commit. */
  write(tx: TransactionWriter<TItem>): void;
  /** For the Transaction of the commit, and for the hooks of the Preview. */
  readonly meta?: TransactionMeta | undefined;
  /**
   * The Key mode of the interaction of keys that shows it, such as `grabMode` for a grab. A mode whose `active` reads it
   * is on exactly while this Preview is shown, whichever Plugin made it, and ends with it. The DOM package ends a
   * Preview with a Key mode when the user turns to something else, as a press of a pointer or Tab. A drag has none.
   */
  readonly keyMode?: KeyMode | undefined;
  /** Where the change snapped, which the snap guide shows while the Preview is shown, such as after a drag modifier. */
  readonly snap?: Snap | undefined;
}

/** A change shown before it commits: the request it was made from, and what its commit would do. */
export interface Preview<TItem extends Item = Item> extends PreviewRequest<TItem> {
  /** Each Item that the commit would change or add, as it would leave it, and each Item of `ids`, by id. */
  readonly items: ReadonlyMap<string, TItem>;
  /** The ids of the Items that the commit would remove. */
  readonly removed: ReadonlySet<string>;
}

/** What a draft of a request gives: its diff with the hooks, and whether the write alone changes anything. */
interface PreviewResult<TItem extends Item> {
  diff: Pick<Transaction<TItem>, 'items' | 'tracks'> | null;
  changes: boolean;
}

/** An error of the write of a request, which goes to the caller of `setPreview`, unlike an error of a hook. */
class WriteFailed extends Error {}

/**
 * A Timeline. `TCommands` are its Commands, which `createTimeline` takes from the Plugins of its list. Code that gets a
 * Timeline without them, such as a View or a component below a context, names the Commands it runs: `run<Contract>`.
 */
export interface TimelineInstance<TItem extends Item = Item, TCommands extends object = NoCommands> {
  /**
   * The state of the Timeline. A listener runs outside the Command that runs, so its Transactions are not labeled as
   * the Command's.
   */
  readonly state: {
    /** The Items by id. For controlled Items, the ones that the owner passed last. */
    readonly items: Readable<ReadonlyMap<string, TItem>>;
    /** The Tracks by id. For controlled Tracks, the ones that the owner passed last. */
    readonly tracks: Readable<ReadonlyMap<string, Track>>;
    /** The Tracks in display order, without the Tracks below a collapsed one. */
    readonly visibleTracks: Readable<readonly VisibleTrack[]>;
    readonly selection: Readable<Selection>;
    readonly focus: Readable<Focus | null>;
    /**
     * The Preview: the change of `setPreview` and what its commit would do, made in the call that changes it or its
     * Items. The `beforeCommit` hooks run for it, so it shows what they write too. An added Item has
     * an id of the Preview, which stays while the change changes; the commit gives it one from `createId`. When a hook
     * throws, the error goes to `onError` and the last Preview that worked stays. `null` without a change to show.
     */
    readonly preview: Readable<Preview<TItem> | null>;
    /**
     * The current time, for text such as a timecode. It follows a play, a pause and a seek at once, and ten times a
     * second while playing and mounted: an unmounted Timeline runs no timer. `now()` is exact.
     */
    readonly time: Readable<number>;
    /** Whether the Clock is playing. */
    readonly playing: Readable<boolean>;
    /**
     * What the Plugins and the options configure, merged. It changes with any of them. Typed with
     * the loose Item type, so a Timeline of a narrower one still is a `TimelineInstance`.
     */
    readonly config: Readable<TimelineConfig>;
  };
  /** Adds a Plugin after the others. Returns the function that removes it. */
  use(plugin: AnyPlugin<TItem>): () => void;
  /**
   * Runs the `setup` of every Plugin, and of every Plugin added later, until the function it returns is called, and
   * the timer of `state.time` while playing. It can run again after that. Several owners can mount one Timeline: the
   * setups are undone and the timer stops when the last one unmounts, so a Timeline that is thrown away holds no timer.
   */
  mount(): () => void;
  /**
   * Every Command of the Plugins as a function: `timeline.commands.select({ ids })`, typed by the list that the Timeline
   * was made with. A Command that `use` adds is here too, but not in the type: run it with `run`.
   */
  readonly commands: CommandFunctions<TCommands>;
  /**
   * Runs a Command that is given as data, for example from a list of them. Returns whether it did something, and
   * throws for a Command that no Plugin brings. `view` is the View that the Command gets in its context: the one that
   * the input came through. A Command outside the type of the Timeline is run with its interface named:
   * `timeline.run<RazorCommands>({ command: 'cut', args: {} })`.
   */
  run<TContract extends object = TCommands>(call: CommandCall<NoInfer<TContract>>, view?: View | null): boolean;
  /** The unit of every time of the Timeline. */
  readonly timeModel: TimeModel;
  /** The Clock that the Timeline plays with, which the playback Commands move. */
  readonly clock: Clock;
  /**
   * Replaces the Selection. The same ids keep the object, so nothing that reads it updates. An id that is not an Item
   * yet stays: an app can select an Item it just added while the owner of controlled Items has not passed it back, and
   * the next change of the Items drops ids that are still missing. Whether an Item may be selected is up to the Plugin
   * that selects, as the selection Plugin leaves out the ones whose options say they are not `selectable`.
   */
  setSelection(selection: Selection): void;
  /** Moves the Focus to an Item, or takes it away with `null`. Throws for an Item that does not exist. */
  setFocus(id: string | null): void;
  /** Emits a text for screen readers as the `announce` event. An empty text emits nothing. */
  announce(text: string): void;
  /** The exact current time, in the unit of the TimeModel, with fractions. */
  now(): number;
  /**
   * Shows a change before it commits, in `state.preview`, or ends the one shown with `null`. Nothing changes until
   * `commitPreview`. The core runs `write` at once on a draft, with the `beforeCommit` hooks; an error of `write` throws
   * here and the Preview before stays. The Preview ends by itself when a Transaction or the owner of controlled Items
   * removes one of its Items or changes its start, duration or Track. A change of another field shows in it. The
   * `write` identifies the request: a caller keeps the one it passed last, and the Preview is its own while
   * `state.preview` has it.
   */
  setPreview(request: PreviewRequest<TItem> | null): void;
  /**
   * Ends the Preview and commits its change, by running its `write` as one Transaction on the Items as they are then.
   * Returns it, or `null` without a Preview or when it changes nothing.
   */
  commitPreview(meta?: TransactionMeta): Transaction<TItem> | null;
  /** The Item with this id in `state.items`, or `undefined` when there is none. */
  getItem(id: string): TItem | undefined;
  /**
   * The options of an Item that a level sets, where the most specific level wins. The package of an option fills in its
   * default, as `itemOptionsOf` of `@timelined/plugins` does. Throws for an Item that does not exist.
   */
  getPartialItemOptions(id: string): Readonly<Partial<ItemOptions>>;
  /** The attributes that the Plugins give the element of an Item. Throws for an Item that does not exist. */
  getItemAttributes(id: string): Readonly<Record<string, string>>;
  /**
   * Whether a Span overlaps another Span on its Track, where the Timeline shows them: the Items of the Preview as it
   * has them, without the ones it removes, and the others where they are. Edges that only touch are no overlap, and a
   * Point or a Span of no duration overlaps nothing. False for an id that is no Item, or that the Preview removes.
   */
  isOverlapping(id: string): boolean;
  /** The Items of a Track that overlap a range of times, in time order. `undefined` asks for the Items without a Track. */
  queryRange(trackId: string | undefined, start: number, end: number): TItem[];
  /**
   * Sets the given options and keeps the others. An option set to `undefined` goes back to its default, except `items`
   * and `tracks`: without them the records are no longer controlled, and the Timeline keeps the ones it has. New
   * `items` or `tracks` throw `in-transaction` inside a Transaction or its hooks, as its commit would overwrite them.
   */
  setOptions(options: TimelineOptions<TItem>): void;
  /**
   * Changes Items and Tracks in one Transaction: every change goes through one, also those of `apply` and
   * `commitPreview`. Returns the committed Transaction, or `null` when nothing changed.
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
    diff: { items?: RecordsDiff<TItem> | undefined; tracks?: RecordsDiff<Track> | undefined },
    meta?: TransactionMeta,
  ): Transaction<TItem> | null;
  /** Listens to an event. Returns the function that stops listening. */
  on<TName extends keyof TimelineEvents>(
    event: TName,
    listener: (payload: TimelineEvents<TItem>[TName]) => void,
  ): () => void;
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * Whether an Item moved away from where it was: it is gone, or its start, duration or Track changed. What a Constraint
 * saw of a change is its place, so a change of another field leaves a Preview on, which shows the new value. An id
 * that was no Item before has not moved.
 */
function movedAway(before: Item | undefined, after: Item | undefined): boolean {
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

/** Throws for an id that two of the records have, as `addItem` does for an id that is taken. */
function checkUniqueIds(records: readonly { id: string }[], kind: 'Item' | 'Track'): void {
  const seen = new Set<string>();
  for (const { id } of records) {
    if (seen.has(id)) {
      throw new TimelinedError('duplicate-id', `Two ${kind}s have the id "${id}".`);
    }
    seen.add(id);
  }
}

function byId<TRecord extends { id: string }>(
  records: readonly TRecord[],
  kind: 'Item' | 'Track',
): ReadonlyMap<string, TRecord> {
  checkUniqueIds(records, kind);
  return new Map(records.map(record => [record.id, record]));
}

/** A Timeline without Plugins: it renders, pans, zooms and plays, and nothing can be selected or edited. */
export function createTimeline<TItem extends Item = Item>(
  options?: TimelineOptions<TItem> & { plugins?: undefined },
): TimelineInstance<TItem>;
/**
 * A Timeline with the Plugins of `plugins`, whose Commands are the type of `timeline.commands`. A list in which two
 * Plugins bring one Command with other arguments, or a Plugin uses a Command with other arguments than the Plugin that
 * brings it, does not compile. The Item type comes from the Items; given as a type argument, the Commands are typed
 * loosely, by name.
 */
export function createTimeline<
  TItem extends Item = Item,
  const TPlugins extends readonly AnyPlugin<TItem>[] = readonly AnyPlugin<TItem>[],
>(
  options: Omit<TimelineOptions<TItem, BindableCommands<TPlugins>>, 'plugins'> & {
    plugins?: TPlugins | undefined;
  } & CheckPlugins<TPlugins>,
): TimelineInstance<TItem, CommandsOf<TPlugins>>;
export function createTimeline<TItem extends Item = Item>(
  initialOptions: object = {},
  // biome-ignore lint/suspicious/noExplicitAny: the overloads type the result, and this signature takes both of them.
): TimelineInstance<TItem, any> {
  // The cast: the overloads take the options, typed by the Plugins of their list.
  let options = initialOptions as TimelineOptions<TItem>;
  (options.items ?? options.defaultItems ?? []).forEach(checkItem);
  const items = atom(byId(options.items ?? options.defaultItems ?? [], 'Item'));
  (options.tracks ?? options.defaultTracks ?? []).forEach(checkTrackOrder);
  const tracks = atom(byId(options.tracks ?? withOrder(options.defaultTracks ?? []), 'Track'));
  const timeModel = options.timeModel ?? milliseconds();
  const clock = options.clock ?? createClock();
  const clockState = followClock(clock, timeModel);
  const { time, playing, now } = clockState;

  const rangeIndex = createRangeIndex<TItem>();
  rangeIndex.reset(items.get().values());
  const visibleTracks = computed(() => toVisibleTracks(tracks.get()));
  const selection = atom<Selection>(options.defaultSelection ?? { kind: 'item', ids: [] });
  const focus = atom<Focus | null>(null);

  // What the owner of controlled records was last told. A change that the owner did not take leaves the base of the
  // Preview, which then shows the records as they are.
  const reportedItems = createReported<ReadonlyMap<string, TItem>>(() => batch(refreshPreview));
  const reportedTracks = createReported<ReadonlyMap<string, Track>>(() => batch(refreshPreview));

  // Each call of `use`, so its remover removes its own entry, also when the same Plugin was added twice.
  const addedEntries: { plugin: AnyPlugin<TItem> }[] = [];
  // What the config is made from. `added` are the Plugins of `use`.
  const configInputs = atom<{ options: TimelineOptions<TItem>; added: readonly AnyPlugin<TItem>[] }>({
    options,
    added: [],
  });
  // The last config, kept while its Plugins and its options are the same objects, as when a component passes a new
  // list with the same Plugins in every render.
  let lastConfig: { config: TimelineConfig<TItem>; options: TimelineOptions<TItem> } | null = null;
  const config = computed(() => {
    const { options: current, added } = configInputs.get();
    const plugins = pluginList([...(current.plugins ?? []), ...added]);
    const same =
      lastConfig !== null &&
      plugins.length === lastConfig.config.plugins.length &&
      plugins.every((plugin, index) => plugin === lastConfig?.config.plugins[index]) &&
      configKeys.every(key => key === 'plugins' || sameConfigOption(current[key], lastConfig?.options[key]));
    if (!(same && lastConfig)) {
      lastConfig = { config: resolveConfig(plugins, current), options: current };
    }
    return lastConfig.config;
  });

  // The Plugins whose setup ran, with what undoes it, while the Timeline is mounted. By object: a new Plugin object
  // is set up again, so make Plugins once, outside of a render. Each owner, such as a component, mounts the Timeline
  // once, and the setups are undone when the last one unmounts.
  let mounted: Map<AnyPlugin<TItem>, (() => void) | undefined> | null = null;
  let mounts = 0;

  /** The draft of the running Transaction, which a nested `transact` joins. `null` while none runs. */
  let draft: Draft<TItem> | null = null;
  // The Command that runs, for the source and the name of its Transactions.
  let activeCall: { source: TransactionSource; command: string } | null = null;

  // The change to show, from `setPreview`.
  const pending = atom<PreviewRequest<TItem> | null>(null);
  const preview = atom<Preview<TItem> | null>(null);
  // The Items of each Preview as a list, made once for all the Items that ask whether they overlap.
  const previewLists = new WeakMap<Preview<TItem>, readonly TItem[]>();
  function previewListOf(shown: Preview<TItem> | null): readonly TItem[] {
    if (!shown) {
      return [];
    }
    let list = previewLists.get(shown);
    if (!list) {
      list = [...shown.items.values()];
      previewLists.set(shown, list);
    }
    return list;
  }
  // What the Preview was made from, so a call that changes none of it does not run the hooks again.
  let previewInputs: readonly unknown[] = [];
  // Whether the write of the Preview changes anything, so a commit of nothing commits nothing.
  let previewChanges = false;
  // What threw last for which Items, so a broken hook is reported once for a drag and not in every frame of it.
  let failed: { ids: readonly string[]; message: string } | null = null;

  // Item records are immutable, so the options of one stay the same until the Tracks or the options change.
  let optionsCache: {
    tracks: ReadonlyMap<string, Track>;
    itemOptions: PartialItemOptions;
    itemTypes: TimelineConfig<TItem>['itemTypes'];
    byItem: WeakMap<TItem, Partial<ItemOptions>>;
  } | null = null;

  const emitter = createEmitter<TimelineEvents<TItem>>(callSafely);

  /** The Items that a Transaction builds on: the ones last reported to the owner of controlled Items, or else `items`. */
  function baseItems(): ReadonlyMap<string, TItem> {
    return reportedItems.get() ?? items.get();
  }

  /** The Tracks that a Transaction builds on, as `baseItems`. */
  function baseTracks(): ReadonlyMap<string, Track> {
    return reportedTracks.get() ?? tracks.get();
  }

  /**
   * Makes the Preview again when the change to show or what it is made from changed. Called in a batch with each
   * change of them, so that nothing reads a new change with an old Preview. An error goes to `onError`, and the last Preview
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
    const base = baseItems();
    const inputs = [request, base, baseTracks(), visibleTracks.get(), config.get()];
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
        // The Items of the last Preview that worked, with the latest request, so its caller still finds its `write`.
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

  /** The Preview of a request, from the base it was drafted on and the diff of the draft. */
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

  /** Sets the Selection. An equal one keeps its object, so nothing that reads it updates. */
  function setSelection(next: Selection): void {
    const current = selection.get();
    if (current.kind !== next.kind || !sameIds(current.ids, next.ids)) {
      batch(() => {
        selection.set(next);
        refreshPreview();
      });
    }
  }

  /**
   * After the Items changed from `before`: drops the ids of the Selection that are not Items, takes the Focus
   * from an Item that is gone, and ends a Preview one of whose Items moved away.
   */
  function followItems(before: ReadonlyMap<string, TItem>): void {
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
      pending.set(null);
    }
  }

  function optionsOf(item: TItem): Partial<ItemOptions> {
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

  function announce(text: string): void {
    if (text) {
      emitter.emit('announce', { message: text });
    }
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

  /** The id of a new Item that a Transaction commits. */
  function newItemId(source: TItem): string {
    return options.createId ? options.createId({ kind: 'item', source }) : randomId();
  }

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
        // A hook that an earlier one removed does not run.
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
    fromItems: ReadonlyMap<string, TItem>,
    fromTracks: ReadonlyMap<string, Track>,
    newId: DraftContext<TItem>['newItemId'],
    use: (current: Draft<TItem>) => TResult,
  ): TResult {
    const outer = draft;
    try {
      const current = createDraft(fromItems, fromTracks, {
        // The index is of the displayed Items. While the owner of controlled Items has not passed the last change
        // back, the base is the reported Items, which the index does not have.
        queryBase: (trackId, start, end) =>
          fromItems === items.get()
            ? rangeIndex.query(trackId, start, end)
            : [...fromItems.values()].filter(item => touches(item, trackId, start, end)),
        newItemId: newId,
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
    return withDraft(baseItems(), baseTracks(), previewId, draftOfPreview => {
      try {
        request.write(draftOfPreview.writer);
      } catch (error) {
        throw new WriteFailed('The write of a Preview threw.', { cause: error });
      }
      const written = draftOfPreview.writer.diff();
      const changes = !(isEmptyDiff(written.items) && isEmptyDiff(written.tracks));
      if (withHooks && changes) {
        runHooks(draftOfPreview, aboutOf(request.meta ?? {}), true);
      }
      return { diff: draftOfPreview.finishDiff(), changes };
    });
  }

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

  /** State whose listeners run outside the Command that runs. */
  function isolated<T>(state: Readable<T>): Readable<T> {
    return { get: state.get, subscribe: listener => state.subscribe(value => outsideCall(() => listener(value))) };
  }

  /** Changes what the config is made from, after a check of the list of Plugins, so a mistake changes nothing. */
  function setConfigInputs(next: { options: TimelineOptions<TItem>; added: readonly AnyPlugin<TItem>[] }): void {
    pluginList([...(next.options.plugins ?? []), ...next.added]);
    batch(() => {
      configInputs.set(next);
      refreshPreview();
    });
  }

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

  /** Whether the config has a Command of this name. */
  function hasCommand(command: string | symbol): command is string {
    return typeof command === 'string' && Object.hasOwn(config.get().commands, command);
  }

  /** The function of `timeline.commands` that runs a Command. */
  function commandFunction(command: string): (args?: unknown) => boolean {
    return args => timeline.run({ command, args });
  }

  const timeline: TimelineInstance<TItem, AnyCommands> = {
    state: {
      items: isolated(items),
      tracks: isolated(tracks),
      visibleTracks: isolated(visibleTracks),
      selection: isolated(selection),
      focus: isolated(focus),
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
      const itemsBefore = baseItems();
      const tracksBefore = baseTracks();
      const about = aboutOf(meta);
      const selectionBefore = selection.get();
      const { result, nextSelection } = withDraft(itemsBefore, tracksBefore, newItemId, current => {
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
      const itemsChanged = nextItems !== itemsBefore;
      const tracksChanged = nextTracks !== tracksBefore;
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
          followItems(before);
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
      if (draft && ((next.items && next.items !== options.items) || (next.tracks && next.tracks !== options.tracks))) {
        throw new TimelinedError(
          'in-transaction',
          'setOptions cannot set items or tracks inside a Transaction or its hooks: the commit would overwrite them.',
        );
      }
      // Only a new array: an adapter passes the same one again after every render.
      // Before anything changes, so records that are not valid change nothing.
      if (next.items !== options.items && next.items) {
        next.items.forEach(checkItem);
        checkUniqueIds(next.items, 'Item');
      }
      if (next.tracks !== options.tracks && next.tracks) {
        next.tracks.forEach(checkTrackOrder);
        checkUniqueIds(next.tracks, 'Track');
      }
      const previous = options;
      const changesConfig = configKeys.some(key => key in next && !sameConfigOption(next[key], options[key]));
      const merged = { ...options, ...next };
      const nextInputs = { ...configInputs.get(), options: merged };
      // Before anything changes, so a mistake in the list of Plugins changes nothing.
      if (changesConfig) {
        pluginList([...(nextInputs.options.plugins ?? []), ...nextInputs.added]);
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
          const nextItems = byId(options.items, 'Item');
          const before = items.get();
          rangeIndex.apply(diffOf(before, nextItems), nextItems.values());
          items.set(nextItems);
          followItems(before);
        }
        if (options.tracks !== undefined && options.tracks !== previous.tracks) {
          tracks.set(byId(options.tracks, 'Track'));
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
      const def: CommandDef<unknown, TItem, AnyCommands> | undefined = config.get().commands[call.command];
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
    // A function for each Command that the config has, by name, which runs it.
    commands: new Proxy({} as CommandFunctions<AnyCommands>, {
      get: (_, command) => (hasCommand(command) ? commandFunction(command) : undefined),
      has: (_, command) => hasCommand(command),
      ownKeys: () => Object.keys(config.get().commands),
      getOwnPropertyDescriptor: (_, command) =>
        hasCommand(command) ? { configurable: true, enumerable: true, value: commandFunction(command) } : undefined,
    }),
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
        clockState.setActive(true);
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
        // The setups are undone before the Clock stops: a listener of its time may mount again, and that mount has to
        // start with none of them left. An undo may mount again too, and then the Clock keeps running for that mount.
        const undos = [...(mounted ?? [])].reverse();
        mounted = null;
        for (const [, undo] of undos) {
          callSafely(() => undo?.());
        }
        if (mounts === 0) {
          callSafely(() => clockState.setActive(false));
        }
      };
    },
    setPreview(request) {
      const before = pending.get();
      batch(() => {
        pending.set(request);
        try {
          refreshPreview(true);
        } catch (error) {
          pending.set(before);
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
        pending.set(null);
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
      return timeline.transact(tx => writeDiff(tx, diff), meta);
    },
    getItem: id => items.get().get(id),
    getPartialItemOptions(id) {
      const item = items.get().get(id);
      if (!item) {
        throw new TimelinedError('unknown-item', `The Item "${id}" does not exist.`);
      }
      return optionsOf(item);
    },
    isOverlapping(id) {
      const shown = preview.get();
      // An Item that the Preview removes is not shown, so it overlaps nothing.
      if (shown?.removed.has(id)) {
        return false;
      }
      const previews = shown?.items;
      const item = previews?.get(id) ?? items.get().get(id);
      if (!item?.duration) {
        return false;
      }
      const { start, trackId } = item;
      const end = start + item.duration;
      const crosses = (other: TItem): boolean =>
        other.id !== id &&
        other.trackId === trackId &&
        other.duration !== undefined &&
        other.duration > 0 &&
        other.start < end &&
        other.start + other.duration > start;
      return (
        timeline
          .queryRange(trackId, start, end)
          .some(other => !(previews?.has(other.id) || shown?.removed.has(other.id)) && crosses(other)) ||
        previewListOf(shown).some(crosses)
      );
    },
    getItemAttributes(id) {
      const item = items.get().get(id);
      if (!item) {
        throw new TimelinedError('unknown-item', `The Item "${id}" does not exist.`);
      }
      const attributes: Record<string, string> = {};
      for (const plugin of config.get().plugins) {
        for (const [name, value] of Object.entries(plugin.itemAttributes?.(item, timeline) ?? {})) {
          if (value === undefined) {
            delete attributes[name];
          } else {
            attributes[name] = value;
          }
        }
      }
      return attributes;
    },
  };
  return timeline;
}
