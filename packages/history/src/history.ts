import {
  type AnyItem,
  type AnyTrack,
  invertDiff,
  type Plugin,
  type Readable,
  type RecordsDiff,
  TimelinedError,
  type TimelineInstance,
  type Transaction,
} from '@timelined/core';
import { composeDiffs } from './compose';

declare module '@timelined/core' {
  interface TransactionData {
    /** `'ignore'` keeps the Transaction out of the history. */
    history?: 'ignore';
  }
}

/** The Commands of the history Plugin. */
export interface HistoryCommands {
  /** Undoes the last step. */
  undo: undefined;
  /** Redoes the last step that was undone. */
  redo: undefined;
}

export interface HistoryOptions {
  /** The most steps that can be undone. 100 without it. */
  limit?: number | undefined;
  /**
   * Changes of the user by the same Command to the same records, each within this many milliseconds of the one before,
   * are one step, such as the nudges of a held key. 500 without it, as in CodeMirror and ProseMirror.
   */
  groupWithin?: number | undefined;
  /** Whether Mod+Z undoes, and Shift+Mod+Z and Mod+Y redo. True without it. */
  bindings?: boolean | undefined;
}

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
}

/** The history Plugin, with its state and its actions, which also work outside of a key or a Command. */
export interface HistoryPlugin<TItem extends AnyItem = AnyItem> extends Plugin<TItem, HistoryCommands> {
  readonly state: Readable<HistoryState>;
  /** Returns whether a step was undone. False before the Timeline is mounted. */
  undo(): boolean;
  /** Returns whether a step was redone. False before the Timeline is mounted. */
  redo(): boolean;
  /** Forgets every step. */
  clear(): void;
}

/** One step: what it changed, and of which Command, source and records it came, for the grouping. */
interface Step<TItem extends AnyItem> {
  items: RecordsDiff<TItem>;
  tracks: RecordsDiff<AnyTrack>;
  command: string | undefined;
  source: Transaction['source'];
  at: number;
  /** The ids of the records that its first change touched. */
  ids: ReadonlySet<string>;
  /** The Selection before its first change, which an undo restores, and after its last, which a redo restores. */
  selection: Transaction['selection'];
}

/** The ids of every Item and Track that a Transaction changed, with a prefix, as an Item and a Track can share one. */
function touchedIds(transaction: Transaction<AnyItem>): Set<string> {
  const ids = (prefix: string, diff: RecordsDiff<unknown>) =>
    [...Object.keys(diff.added), ...Object.keys(diff.updated), ...Object.keys(diff.removed)].map(id => prefix + id);
  return new Set([...ids('item:', transaction.items), ...ids('track:', transaction.tracks)]);
}

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size === b.size && [...a].every(id => b.has(id));

/** Whether a diff changes a record. */
function changes(diff: Pick<Transaction<AnyItem>, 'items' | 'tracks'>): boolean {
  return [diff.items, diff.tracks].some(
    ({ added, updated, removed }) =>
      Object.keys(added).length + Object.keys(updated).length + Object.keys(removed).length > 0,
  );
}

/**
 * Undo and redo. It records every committed Transaction, except those of another copy of the document (source
 * `remote`), its own (source `history`), and those whose `meta.history` is `'ignore'`. An undo makes the inverted diff
 * with `timeline.apply`, so it keeps a change made since to other fields, and goes through the owner of controlled
 * Items. An undo restores the Selection from before the step, and a redo the one from after it. Make it once, and
 * pass the same object to the Timeline. It keeps the history of one Timeline: set up on another one, it starts empty.
 *
 * ```ts
 * const undo = history();
 * const timeline = createTimeline({ plugins: [...editorPreset(), undo] });
 * ```
 */
export function history<TItem extends AnyItem = AnyItem>(options: HistoryOptions = {}): HistoryPlugin<TItem> {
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
  function replay(from: Step<TItem>[], to: Step<TItem>[], invert: boolean, command: 'undo' | 'redo'): boolean {
    if (!timeline) {
      return false;
    }
    if (timeline.isTransacting()) {
      // Its change would join the running Transaction and commit under the source of that one.
      throw new TimelinedError('in-transaction', `${command} cannot run inside a Transaction.`);
    }
    open = null;
    for (let step = from.at(-1); step; step = from.at(-1)) {
      const items = invert ? invertDiff(step.items) : step.items;
      const tracks = invert ? invertDiff(step.tracks) : step.tracks;
      const selection = invert ? step.selection.before : step.selection.after;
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
    }
    changed();
    return false;
  }

  const plugin: HistoryPlugin<TItem> = {
    name: 'history',
    commands: {
      undo: { run: () => plugin.undo() },
      redo: { run: () => plugin.redo() },
    },
    bindings: bindings
      ? [
          { key: 'Mod+z', command: 'undo' },
          { key: 'Shift+Mod+z', command: 'redo' },
          { key: 'Mod+y', command: 'redo' },
        ]
      : [],
    setup(own) {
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
    undo: () => replay(done, undone, true, 'undo'),
    redo: () => replay(undone, done, false, 'redo'),
    clear() {
      done.length = 0;
      undone.length = 0;
      open = null;
      changed();
    },
  };
  return plugin;
}
