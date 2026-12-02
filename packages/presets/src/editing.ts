import {
  applyListOption,
  type Binding,
  batch,
  type CommandDef,
  type Item,
  type ListOption,
  type Plugin,
  type PluginCommands,
  type PointerHandler,
  type Snap,
  type TimelineInstance,
  type Transaction,
} from '@timelined/core';
import type { GestureChange } from './change';
import { checkFinite, checkInteger } from './check';
import { type Constraint, defaultConstraints } from './constraints';
import { modified } from './drag-modifiers';
import { constrain, itemsTaking, selectedItems, startChange, writeChange } from './edit-rules';
import type { FocusCommands } from './focus';
import { itemOptionsOf } from './item-options';
import { defaultMessages, type Messages } from './messages';
import type { SelectionCommands } from './selection';
import { announceStep, keyStepFrom } from './shared';
import { isInside, splitItem } from './split';

/** The Commands of the editing Plugin. */
export interface EditingCommands {
  /** Removes the selected Items, in one Transaction. */
  remove: undefined;
  /**
   * Moves the selected Items, in one Transaction: by `delta` in time, in the unit of the TimeModel, and by `trackDelta`
   * Tracks, where a positive number is down. The Items move as a group, as far as the Constraints allow: by default it
   * stops at the first and the last Track. A Preview of a moved Item ends, as with any Transaction on its Items.
   */
  move: { delta?: number; trackDelta?: number };
  /**
   * Moves one edge of each selected Item that has a duration by `delta`, in the unit of the TimeModel, in one
   * Transaction. The other edge stays where it is. Points stay as they are. The Items change as a group, as far as the
   * Constraints allow: by default each one stays at least 1 long. A Preview of a changed Item ends.
   */
  resize: { edge: 'start' | 'end'; delta: number };
  /**
   * Cuts each selected Item that `at` is inside into two at that time, in one Transaction, unless a Constraint rejects
   * it: by default when a part would be shorter than 1. `at` is the current time without it. The left part keeps the id,
   * so the Selection and the Focus stay on it. The right part is a copy with a new id from `createId`. Points and Items
   * that `at` is on the edge of stay whole. A Preview of a cut Item ends.
   */
  split: { at?: number };
  /**
   * Moves the selected Items by one key step, in one Transaction, as far as the Constraints allow: the Item with the
   * Focus, or else the first selected one, starts one step from where it started. With the View of a key the step goes
   * to the next line of its grid or is its fixed step (`View.stepFrom`); without a View it is the fixed step of the
   * TimeModel, or one time unit.
   */
  nudge: { direction: 'earlier' | 'later'; large?: boolean };
  /** Ends the Preview without a change, of a drag or the app. A key bound to it is left to the page without one. */
  cancel: undefined;
}

/** The Commands of other Plugins that a drag runs, when they are there. */
type EditingUses = Pick<FocusCommands, 'focus'> & Pick<SelectionCommands, 'select'>;

const ids = (items: readonly Item[]): string[] => items.map(item => item.id);

/**
 * Makes a move or a resize of the selected Items at once, after the Constraints, as the commit of a drag would. Returns
 * `false` when no selected Item can take the change, `null` when the Constraints rejected it or left nothing to change,
 * and else the Transaction.
 */
function commitChange(timeline: TimelineInstance, change: GestureChange): Transaction | null | false {
  const items = itemsTaking(timeline, change);
  if (items.length === 0) {
    return false;
  }
  const next = constrain(timeline, { ...change, items });
  if (!next || (next.delta === 0 && (next.kind !== 'move' || next.trackDelta === 0))) {
    return null;
  }
  return timeline.transact(writeChange(timeline, ids(items), next));
}

/** The selected Items whose options allow an edit: the option of that edit, and `selectable`. */
function selectedAllowing(timeline: TimelineInstance, option: 'removable' | 'splittable'): Item[] {
  return selectedItems(timeline).filter(item => {
    const options = itemOptionsOf(timeline, item.id);
    return options[option] && options.selectable;
  });
}

const cancel: CommandDef<undefined, Item, EditingCommands> = {
  run({ timeline }) {
    if (!timeline.state.preview.get()) {
      return false;
    }
    timeline.setPreview(null);
    return true;
  },
};

/**
 * Alt and an arrow key move the selected Items: up and down to another Track, left and right by a key step, a large
 * one with Shift. Delete and Backspace remove them, S splits them at the current time, Escape cancels a Preview.
 */
const editingBindings: readonly Binding<EditingCommands>[] = [
  ...(['ArrowUp', 'ArrowDown'] as const).map(
    (key, down): Binding<EditingCommands> => ({
      key: `Alt+${key}`,
      command: 'move',
      args: { trackDelta: down ? 1 : -1 },
    }),
  ),
  ...(['ArrowLeft', 'ArrowRight'] as const).flatMap((key, later): Binding<EditingCommands>[] => {
    const direction = later ? 'later' : 'earlier';
    return [
      { key: `Alt+${key}`, command: 'nudge', args: { direction }, repeat: true },
      { key: `Shift+Alt+${key}`, command: 'nudge', args: { direction, large: true }, repeat: true },
    ];
  }),
  { key: 'Delete', command: 'remove' },
  { key: 'Backspace', command: 'remove' },
  { key: 's', command: 'split', args: {} },
  { key: 'Escape', command: 'cancel' },
];

/**
 * A drag on an Item moves the selected Items, and one on an edge resizes them at that edge: a Gesture, shown with
 * `setPreview`, that commits when the drag ends. The Item is selected first, unless it is selected already. An edge of
 * a Point has nothing to resize. Each move goes through the drag modifiers of the Timeline, such as the snap of the
 * snapping Plugin, and then the Constraints. It is about the Items it started with, and goes on only while the Preview is the one it set last.
 */
const dragHandler: PointerHandler<Item, PluginCommands<EditingCommands, EditingUses>> = {
  drag({ target, time, trackIndex }, { timeline, view }) {
    if (target.kind !== 'item' && target.kind !== 'itemEdge') {
      return null;
    }
    const item = timeline.getItem(target.id);
    if (!item || (target.kind === 'itemEdge' && item.duration === undefined)) {
      return null;
    }
    const { id } = target;
    // Without a `select` Command, which the selection Plugin brings, a drag on an Item that is not selected would drag
    // the selected ones, so it starts no drag.
    if (!(timeline.state.selection.get().ids.includes(id) || 'select' in timeline.commands)) {
      return null;
    }
    const start = startChange(target.kind === 'item' ? 'item' : target.edge);
    const command = start.kind;
    let items: Item[] = [];
    let shown: GestureChange | null = null;
    // The write that this drag showed last, so it knows its Preview from one that replaced it.
    let shownWrite: unknown = null;
    function show(change: GestureChange, snap?: Snap): void {
      const write = writeChange(timeline, ids(items), change);
      timeline.setPreview({ ids: ids(items), write, meta: { source: 'user', command }, snap });
      // After setPreview, which throws for a write that throws and keeps the Preview before.
      shownWrite = write;
    }
    batch(() => {
      if ('focus' in timeline.commands) {
        timeline.run({ command: 'focus', args: { id } }, view);
      }
      if (!timeline.state.selection.get().ids.includes(id)) {
        timeline.run({ command: 'select', args: { ids: [id] } }, view);
      }
      items = itemsTaking(timeline, start);
      shown = items.length > 0 ? constrain(timeline, { ...start, items }) : null;
      if (shown) {
        show(shown);
      }
    });
    // Without a change to show, because no Item can take it or a Constraint rejected it, the press stays a click.
    if (!shown) {
      return null;
    }
    const ours = (): boolean => timeline.state.preview.get()?.write === shownWrite;
    // The Track delta of the last move over a Track: a move over no Track keeps it.
    let trackDelta = 0;
    return {
      move(at) {
        if (!ours()) {
          return false;
        }
        // From the time of the press and not its x, so the grabbed point stays under the pointer when the View pans or
        // zooms.
        const delta = Math.round(at.time - time);
        let change: GestureChange;
        if (target.kind === 'itemEdge') {
          change = { kind: 'resize', edge: target.edge, delta };
        } else {
          if (at.trackIndex !== null && trackIndex !== null) {
            trackDelta = at.trackIndex - trackIndex;
          }
          change = { kind: 'move', delta, trackDelta };
        }
        const result = modified(change, { timeline, view, items, mod: at.mod });
        const next = constrain(timeline, { ...result.change, items });
        // A rejected change keeps the last one that was allowed. The snap counts only when the Constraints left it.
        if (next) {
          show(next, next.delta === result.change.delta ? result.snap : undefined);
        }
        return true;
      },
      end() {
        if (ours()) {
          timeline.commitPreview();
        }
        shownWrite = null;
      },
      cancel() {
        if (ours()) {
          timeline.setPreview(null);
        }
        shownWrite = null;
      },
    };
  },
};

/** The options of `editingPlugin`. */
export interface EditingOptions {
  /**
   * Replaces `defaultConstraints`, or a function gets them and returns the list to use. The Constraints of other
   * Plugins join them by key.
   */
  constraints?: ListOption<Constraint>;
  /** Replaces the texts that a nudge says, in place of the ones of `defaultMessages`. */
  messages?: Partial<Pick<Messages, 'step' | 'limit'>> | undefined;
}

/**
 * Moving, resizing, splitting and removing the selected Items, by drag and with the keys for it, as far as the
 * Constraints allow.
 */
export function editingPlugin({
  constraints,
  messages: own = {},
}: EditingOptions = {}): Plugin<Item, EditingCommands, EditingUses> {
  const messages = { ...defaultMessages, ...own };
  return {
    name: 'editing',
    // What a drag can do to the Item, for the cursor and the resize handles. Every edit is made to the Selection.
    itemAttributes(item, timeline) {
      const options = itemOptionsOf(timeline, item.id);
      // A drag selects the Item first, which needs a select Command when it is not selected yet.
      const draggable =
        options.selectable && ('select' in timeline.commands || timeline.state.selection.get().ids.includes(item.id));
      if (!draggable) {
        return {};
      }
      const resizable = item.duration === undefined ? 'none' : options.resizable;
      return {
        'data-movable': options.movable ? '' : undefined,
        'data-resizable': resizable === 'none' ? undefined : resizable,
      };
    },
    commands: {
      move: {
        run({ timeline }, { delta = 0, trackDelta = 0 }) {
          checkFinite('The delta of a move', delta);
          checkInteger('The Track delta of a move', trackDelta);
          return commitChange(timeline, { kind: 'move', delta, trackDelta }) !== false;
        },
      },
      resize: {
        run({ timeline }, { edge, delta }) {
          checkFinite('The delta of a resize', delta);
          return commitChange(timeline, { kind: 'resize', edge, delta }) !== false;
        },
      },
      nudge: {
        run({ timeline, view }, { direction, large = false }) {
          const group = itemsTaking(timeline, startChange('item'));
          const focused = timeline.state.focus.get()?.id;
          const reference = group.find(item => item.id === focused) ?? group[0];
          if (!reference) {
            return false;
          }
          const to = keyStepFrom(timeline, view, reference.start, direction, large);
          const done = commitChange(timeline, { kind: 'move', delta: to - reference.start, trackDelta: 0 });
          // Said from the Transaction and not from the Items, which an owner of controlled Items passes back later.
          const moved = done ? done.items.updated[reference.id] : undefined;
          if (moved && moved[1].start !== moved[0].start) {
            announceStep(timeline, messages.step, {
              items: group,
              part: 'item',
              item: reference,
              time: moved[1].start,
              trackChanged: false,
            });
          } else {
            timeline.announce(messages.limit());
          }
          return true;
        },
      },
      split: {
        run({ timeline }, { at = timeline.now() }) {
          checkFinite('The time of a split', at);
          const group = selectedAllowing(timeline, 'splittable').filter(item => isInside(item, at));
          if (group.length === 0) {
            return false;
          }
          const next = constrain(timeline, { kind: 'split', at, items: group });
          const cut = next ? group.filter(item => isInside(item, next.at)) : [];
          if (next && cut.length > 0) {
            timeline.transact(tx => {
              for (const item of cut) {
                splitItem(timeline, tx, item.id, next.at);
              }
            });
          }
          return true;
        },
      },
      remove: {
        run({ timeline }) {
          const removable = selectedAllowing(timeline, 'removable');
          if (removable.length === 0) {
            return false;
          }
          timeline.transact(tx => {
            for (const { id } of removable) {
              tx.removeItem(id);
            }
          });
          return true;
        },
      },
      cancel,
    },
    bindings: editingBindings,
    pointerHandlers: [dragHandler],
    lists: { constraints: applyListOption(constraints, defaultConstraints) },
  };
}
