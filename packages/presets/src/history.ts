import {
  type Item,
  invertDiff,
  type Plugin,
  type Readable,
  type RecordsDiff,
  TimelinedError,
  type TimelineInstance,
  type Track,
  type Transaction,
} from '@timelined/core';
import { composeDiffs } from './compose';

// A merge, because a Plugin adds a typed field to the meta of every Transaction: with this package installed,
// `meta: { history: 'ignore' }` is checked, and a wrong value is a type error.
declare module '@timelined/core' {
  interface TransactionData {
    /** `'ignore'` keeps the Transaction out of the history. */
    history?: 'ignore';
  }
}

/** The Commands of the history Plugin. Neither takes arguments. */
export interface HistoryCommands {
  /** Undoes the last step, as `undo()` of the Plugin does. Returns `false` when it undid nothing. */
  undo: undefined;
  /** Redoes the last step that was undone, as `redo()` of the Plugin does. Returns `false` when it redid nothing. */
  redo: undefined;
}

/** The options of `historyPlugin()`. */
export interface HistoryOptions {
  /** The most steps that can be undone. The oldest step goes when a new one would pass it. 100 without it. */
  limit?: number | undefined;
  /**
   * Changes of the user by the same Command to the same records, each within this many milliseconds of the one before,
   * are one step, such as the nudges of a held key. 500 without it, as in CodeMirror and ProseMirror.
   */
  groupWithin?: number | undefined;
  /**
   * Whether the Plugin brings the Bindings Mod+Z for undo, and Shift+Mod+Z and Mod+Y for redo. True without it.
   * `false` leaves the Plugin without Bindings: the Commands and the methods of the Plugin still work, and an app can
   * bind the Commands to keys of its own.
   */
  bindings?: boolean | undefined;
}

/** What the history can do now, for the state of undo and redo buttons. */
export interface HistoryState {
  /** Whether there is a step to undo. */
  canUndo: boolean;
  /** Whether there is a step to redo. An undo makes one, and a new change that is recorded drops them all. */
  canRedo: boolean;
}

/** The history Plugin, with its state and its actions, which also work outside of a key or a Command. */
export interface HistoryPlugin<TItem extends Item = Item> extends Plugin<TItem, HistoryCommands> {
  /** What the history can do now. A listener runs when `canUndo` or `canRedo` changes. */
  readonly state: Readable<HistoryState>;
  /** Returns whether a step was undone. False before the Timeline is mounted. */
  undo(): boolean;
  /** Returns whether a step was redone. False before the Timeline is mounted. */
  redo(): boolean;
  /** Forgets every step. */
  clear(): void;
}

/** One step: what it changed, and of which Command, source and records it came, for the grouping. */
interface Step<TItem extends Item> {
  items: RecordsDiff<TItem>;
  tracks: RecordsDiff<Track>;
  command: string | undefined;
  source: Transaction['source'];
  /** When its last change was recorded, in milliseconds. */
  at: number;
  /** The ids of the records that its first change touched. */
  ids: ReadonlySet<string>;
  /** The Selection before its first change, which an undo restores, and after its last, which a redo restores. */
  selection: Transaction['selection'];
}

/** The diffs of a Transaction, or of one that is still running. */
type Diffs = Pick<Transaction, 'items' | 'tracks'>;

/** The ids of every Item and Track that the diffs touch, with a prefix, as an Item and a Track can share one. */
function touchedIds(diffs: Diffs): Set<string> {
  const ids = (prefix: string, diff: RecordsDiff<unknown>) =>
    [...Object.keys(diff.added), ...Object.keys(diff.updated), ...Object.keys(diff.removed)].map(id => prefix + id);
  return new Set([...ids('item:', diffs.items), ...ids('track:', diffs.tracks)]);
}

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size === b.size && [...a].every(id => b.has(id));

/** Whether the diffs change a record. */
const changes = (diffs: Diffs): boolean => touchedIds(diffs).size > 0;

/**
 * Undo and redo. It records every committed Transaction, except those of another copy of the document (source
 * `remote`), its own (source `history`), and those whose `meta.history` is `'ignore'`. An undo makes the inverted diff
 * with `timeline.apply`, so it keeps a change made since to other fields, and goes through the owner of controlled
 * Items. An undo restores the Selection from before the step, and a redo the one from after it. Make it once, and
 * pass the same object to the Timeline. It keeps the history of one Timeline: set up on another one, it starts empty,
 * and its setup throws while it is still mounted on the first one, so make one for each Timeline.
 * `TItem` is the Item type of that Timeline.
 *
 * ```ts
 * const undo = historyPlugin();
 * const timeline = createTimeline({ plugins: [...editorPreset(), undo] });
 * ```
 */
export function historyPlugin<TItem extends Item = Item>(options: HistoryOptions = {}): HistoryPlugin<TItem> {
  const { limit = 100, groupWithin = 500, bindings = true } = options;
  const done: Step<TItem>[] = [];
  const undone: Step<TItem>[] = [];
  const listeners = new Set<(state: HistoryState) => void>();
  let timeline: TimelineInstance<TItem> | null = null;
  // The Timeline that the steps are of: another one starts with an empty history.
  let recordedOn: TimelineInstance<TItem> | null = null;
  // The step that a change of the same Command can still join. None after an undo, a redo or a clear.
  let open: Step<TItem> | null = null;
  let state: HistoryState = { canUndo: false, canRedo: false };

  /** Tells the listeners of the state when `canUndo` or `canRedo` changed. */
  function changed(): void {
    const next = { canUndo: done.length > 0, canRedo: undone.length > 0 };
    if (next.canUndo !== state.canUndo || next.canRedo !== state.canRedo) {
      state = next;
      for (const listener of [...listeners]) {
        listener(state);
      }
    }
  }

  function record(transaction: Transaction<TItem>): void {
    if (transaction.source === 'history' || transaction.source === 'remote' || transaction.meta?.history === 'ignore') {
      // A later change must not join the step before this one, or an undo of it would undo this one too.
      open = null;
      return;
    }
    const at = Date.now();
    const ids = touchedIds(transaction);
    const last = done.at(-1);
    const joins =
      last !== undefined &&
      last === open &&
      transaction.source === 'user' &&
      last.source === 'user' &&
      transaction.command !== undefined &&
      transaction.command === last.command &&
      at - last.at <= groupWithin &&
      sameSet(ids, last.ids);
    if (joins) {
      last.items = composeDiffs(last.items, transaction.items);
      last.tracks = composeDiffs(last.tracks, transaction.tracks);
      last.selection = { before: last.selection.before, after: transaction.selection.after };
      last.at = at;
    } else {
      open = {
        items: transaction.items,
        tracks: transaction.tracks,
        command: transaction.command,
        source: transaction.source,
        at,
        ids,
        selection: transaction.selection,
      };
      done.push(open);
      if (done.length > limit) {
        done.shift();
      }
    }
    undone.length = 0;
    changed();
  }

  /**
   * Makes the change of the last step of `from`, inverted for an undo, and moves the step to `to`. A step that changes
   * nothing any more, such as one of an Item that is gone, is dropped, and the one before it is tried. A step stays
   * where it is when the change throws, so it can be tried again.
   */
  function replay(from: Step<TItem>[], to: Step<TItem>[], command: 'undo' | 'redo'): boolean {
    if (!timeline) {
      return false;
    }
    if (timeline.isTransacting()) {
      // Its change would join the running Transaction and commit under the source of that one.
      throw new TimelinedError('in-transaction', `${command} cannot run inside a Transaction.`);
    }
    open = null;
    const invert = command === 'undo';
    let step = from.at(-1);
    while (step) {
      const items = invert ? invertDiff(step.items) : step.items;
      const tracks = invert ? invertDiff(step.tracks) : step.tracks;
      const selection = invert ? step.selection.before : step.selection.after;
      // A const, as the callback of `transact` does not see that `timeline` is not null.
      const own = timeline;
      // The records and the Selection of the step in one Transaction: the `apply` inside joins it.
      const applied = own.transact(
        tx => {
          own.apply({ items, tracks });
          if (changes(tx.diff())) {
            // Without the Items that are gone since, for example removed by a collaborator.
            tx.setSelection({ ...selection, ids: selection.ids.filter(id => tx.getItem(id) !== undefined) });
          }
        },
        { source: 'history', command },
      );
      // By identity: a listener that changed records during the change has put its own step on top of it.
      from.splice(from.lastIndexOf(step), 1);
      if (applied) {
        // After the change: a change that a callback or a listener makes during it is a new step, which empties
        // `undone` before this step is put there.
        to.push(step);
        changed();
        return true;
      }
      step = from.at(-1);
    }
    changed();
    return false;
  }

  const plugin: HistoryPlugin<TItem> = {
    name: 'history',
    commands: {
      // Only on the Timeline whose steps it holds: another one, whose setup it refused, has the Commands too.
      undo: { run: context => context.timeline === timeline && plugin.undo() },
      redo: { run: context => context.timeline === timeline && plugin.redo() },
    },
    bindings: bindings
      ? [
          { key: 'Mod+z', command: 'undo' },
          { key: 'Shift+Mod+z', command: 'redo' },
          { key: 'Mod+y', command: 'redo' },
        ]
      : [],
    setup(own) {
      if (timeline && timeline !== own) {
        // One object holds the steps of one Timeline: make one for each Timeline.
        throw new TimelinedError(
          'invalid-argument',
          'This history Plugin is mounted on another Timeline. Make one historyPlugin() for each Timeline.',
        );
      }
      if (recordedOn !== own) {
        plugin.clear();
        recordedOn = own;
      }
      timeline = own;
      const stop = own.on('transaction', record);
      return () => {
        stop();
        if (timeline === own) {
          timeline = null;
        }
      };
    },
    state: {
      get: () => state,
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
    undo: () => replay(done, undone, 'undo'),
    redo: () => replay(undone, done, 'redo'),
    clear() {
      done.length = 0;
      undone.length = 0;
      open = null;
      changed();
    },
  };
  return plugin;
}
