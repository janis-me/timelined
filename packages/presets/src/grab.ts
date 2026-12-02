import {
  type AnyItem,
  type Binding,
  batch,
  type CommandDef,
  endOf,
  type Plugin,
  type PreviewRequest,
  type TimelineInstance,
  type View,
} from '@timelined/core';
import type { GestureChange } from './change';
import { changed } from './change';
import { changeForItem, constrain, itemsTaking, startChange, writeChange } from './edit-rules';
import type { EditingCommands } from './editing';
import { grabMode } from './grab-mode';
import type { GrabPart } from './messages';
import { defaultMessages, type Messages } from './messages';
import { announceStep, formatTime, isSelectable, keyStepFrom } from './shared';

/** The Commands of the grab Plugin. */
export interface GrabCommands {
  /**
   * Grabs the selected Items with keys: a part of them is shown as a Preview that claims the grab mode (`grabMode`).
   * `part` is the whole Items without it. A grab of another part commits the change of the part before. When the Item
   * with the Focus is not selected, it is selected first, as a drag selects the Item under the pointer. It grabs only
   * what the Plugin with the move or the resize Command could change, so without one it does nothing.
   */
  grab: { part?: GrabPart };
  /**
   * Moves the grabbed part by a key step, as `nudge` does, from where it is in the Preview. Up and down move whole
   * Items to another Track. Without a grab it does nothing.
   */
  grabStep: { direction: 'earlier' | 'later' | 'up' | 'down'; large?: boolean };
  /** Commits the grabbed change and ends the grab. Without a grab it does nothing. */
  drop: undefined;
  /** Ends the grab without a change, and says so. Without a grab it does nothing, and a Preview of another Plugin stays. */
  cancelGrab: undefined;
}

/** The Commands of the editing Plugin whose presence turns a grab of their kind on. */
type GrabUses = Pick<EditingCommands, 'move' | 'resize'>;

/**
 * The keys of a grab. Alt+Enter or F2 starts one, and the others apply in the grab mode only: the brackets and the
 * backslash pick a part, the arrow keys step it, Enter drops and Escape cancels. Enter alone starts no grab, because it
 * toggles the Selection, as in React Aria.
 */
const grabBindings: readonly Binding<GrabCommands>[] = [
  { key: 'Alt+Enter', command: 'grab', args: {} },
  { key: 'F2', command: 'grab', args: {} },
  { key: 'BracketLeft', command: 'grab', args: { part: 'start' }, when: grabMode },
  { key: 'BracketRight', command: 'grab', args: { part: 'end' }, when: grabMode },
  { key: 'Backslash', command: 'grab', args: { part: 'item' }, when: grabMode },
  ...(['ArrowLeft', 'ArrowRight'] as const).flatMap((key, later): Binding<GrabCommands>[] => {
    const direction = later ? 'later' : 'earlier';
    return [
      { key, command: 'grabStep', args: { direction }, when: grabMode, repeat: true },
      { key: `Shift+${key}`, command: 'grabStep', args: { direction, large: true }, when: grabMode, repeat: true },
    ];
  }),
  { key: 'ArrowUp', command: 'grabStep', args: { direction: 'up' }, when: grabMode },
  { key: 'ArrowDown', command: 'grabStep', args: { direction: 'down' }, when: grabMode },
  { key: 'Enter', command: 'drop', when: grabMode },
  { key: 'Escape', command: 'cancelGrab', when: grabMode },
];

/** A grab in progress: the part that keys hold, the change it shows, and the Items it is about. */
interface Grab {
  part: GrabPart;
  change: GestureChange;
  items: readonly AnyItem[];
}

const sameChange = (a: GestureChange, b: GestureChange): boolean =>
  a.kind === 'move'
    ? b.kind === 'move' && a.delta === b.delta && a.trackDelta === b.trackDelta
    : b.kind === 'resize' && a.edge === b.edge && a.delta === b.delta;

/** The id of the Item with the Focus among the Items of a grab, or else of the first one: what a grab is said about. */
function grabbedId(timeline: TimelineInstance, grab: Grab): string | undefined {
  const focused = timeline.state.focus.get()?.id;
  return grab.items.find(item => item.id === focused)?.id ?? grab.items[0]?.id;
}

/** The Item that a grab is said about, as it is committed. */
function grabbedItem(timeline: TimelineInstance, grab: Grab): AnyItem | undefined {
  const id = grabbedId(timeline, grab);
  return id === undefined ? undefined : timeline.getItem(id);
}

/** The Item that a grab is said about, as the Preview shows it. */
function shownItem(timeline: TimelineInstance, grab: Grab): AnyItem | undefined {
  const id = grabbedId(timeline, grab);
  return id === undefined ? undefined : (timeline.state.preview.get()?.items.get(id) ?? timeline.getItem(id));
}

/** The time of the grabbed part of an Item: its end for a resize of the end, else its start. */
function timeOfGrab(change: GestureChange, shown: AnyItem): number {
  return change.kind === 'resize' && change.edge === 'end' ? endOf(shown) : shown.start;
}

/** The change of a grab after one key step, or `null` when the step cannot apply, such as up for an edge. */
function stepped(
  timeline: TimelineInstance,
  grab: Grab,
  { direction, large = false }: GrabCommands['grabStep'],
  view: View | null,
): GestureChange | null {
  const current = grab.change;
  if (direction === 'up' || direction === 'down') {
    const trackStep = direction === 'down' ? 1 : -1;
    return current.kind === 'move' ? { ...current, trackDelta: current.trackDelta + trackStep } : null;
  }
  // From where the change alone puts the Item, not where a hook holds it, or a held Item would build up delta.
  const item = grabbedItem(timeline, grab);
  if (!item) {
    return null;
  }
  const at = {
    ...item,
    ...changed(timeline.state.visibleTracks.get(), item, changeForItem(timeline, item.id, current)),
  };
  const from = timeOfGrab(current, at);
  return { ...current, delta: current.delta + Math.round(keyStepFrom(timeline, view, from, direction, large) - from) };
}

/** The options of `grabPlugin`. */
export interface GrabOptions {
  /** Replaces the texts that a grab says, in place of the ones of `defaultMessages`. */
  messages?: Partial<Messages> | undefined;
}

/** Moving and resizing with keys alone: grab a part, step it, and drop or cancel it, with the keys for it. */
export function grabPlugin({ messages: own = {} }: GrabOptions = {}): Plugin<AnyItem, GrabCommands, GrabUses> {
  const messages = { ...defaultMessages, ...own };
  // Each grab by the write of its Preview, so it is the grab of a Timeline exactly while that Preview is shown, and one
  // Plugin object serves several Timelines.
  const grabs = new WeakMap<PreviewRequest['write'], Grab>();
  // The Timelines whose last step stopped at a limit, so the limit is said once and not on every press.
  const atLimit = new WeakSet<TimelineInstance>();
  // The grabs whose end a Command of this Plugin said already.
  const said = new WeakSet<Grab>();

  /** The grab of the Preview, or `null` when a drag or the app put another one in its place, or ended it. */
  const active = (timeline: TimelineInstance): Grab | null => {
    const write = timeline.state.preview.get()?.write;
    return (write && grabs.get(write)) ?? null;
  };

  /** The grab of the Preview, with the Item it is said about as the Preview shows it and the time of its part there. */
  function shownGrab(timeline: TimelineInstance): { grab: Grab; item: AnyItem; time: number } | null {
    const grab = active(timeline);
    const item = grab ? shownItem(timeline, grab) : undefined;
    return grab && item ? { grab, item, time: timeOfGrab(grab.change, item) } : null;
  }

  function show(timeline: TimelineInstance, next: Grab): void {
    const ids = next.items.map(item => item.id);
    const write = writeChange(timeline, ids, next.change);
    // Before setPreview, so a listener of the Preview finds the grab. A write that throws leaves an entry that nothing
    // reads.
    grabs.set(write, next);
    timeline.setPreview({ ids, write, meta: { source: 'user', command: next.change.kind }, keyMode: grabMode });
  }

  /** Says that a grab was cancelled, with the time of its part where the Items are now. */
  function sayCancelled(timeline: TimelineInstance, ended: Grab): void {
    const item = grabbedItem(timeline, ended);
    if (item) {
      const at = timeOfGrab(ended.change, item);
      timeline.announce(messages.cancel({ time: at, formatted: formatTime(timeline, at) }));
    }
  }

  /** Ends the grab without a change, and says so. A Preview that is not of this grab stays. */
  const cancelGrab: CommandDef<undefined, AnyItem, GrabCommands> = {
    run({ timeline }) {
      const current = active(timeline);
      if (!current) {
        return false;
      }
      said.add(current);
      timeline.setPreview(null);
      sayCancelled(timeline, current);
      return true;
    },
  };

  return {
    name: 'grab',
    commands: {
      grab: {
        run({ timeline }, { part = 'item' }) {
          // A grab needs the move or the resize Command, so without the editing Plugin, or another that brings them, it
          // does nothing.
          if (!((part === 'item' ? 'move' : 'resize') in timeline.commands)) {
            return false;
          }
          const start = startChange(part);
          const focused = timeline.state.focus.get()?.id;
          const { ids } = timeline.state.selection.get();
          // The grab is about the Item with the Focus, as a drag is about the Item under the pointer.
          const grabbed = (focused !== undefined && !ids.includes(focused) ? [focused] : ids).filter(id =>
            isSelectable(timeline, id),
          );
          const before = timeline.state.selection.get();
          const switched = active(timeline) !== null;
          let started = false;
          batch(() => {
            timeline.setSelection({ kind: 'item', ids: [...grabbed] });
            // No Item can take the new part, such as the end of a Point: the grab before goes on, not committed.
            if (itemsTaking(timeline, start).length === 0) {
              timeline.setSelection(before);
              return;
            }
            // One Preview cannot move and resize, so the part grabbed before is committed, before the Constraints look
            // at the Items for the new part.
            if (switched) {
              timeline.commitPreview();
            }
            const items = itemsTaking(timeline, start);
            const next = items.length > 0 ? constrain(timeline, { ...start, items }) : null;
            // When no Item can take the change after that commit, or a Constraint rejects it, the Selection goes back.
            if (!next) {
              timeline.setSelection(before);
              return;
            }
            show(timeline, { part, change: next, items });
            started = true;
          });
          if (!started) {
            return false;
          }
          atLimit.delete(timeline);
          const shown = shownGrab(timeline);
          if (shown && switched) {
            const { grab, time } = shown;
            timeline.announce(messages.part({ part: grab.part, time, formatted: formatTime(timeline, time) }));
          } else if (shown) {
            const { grab } = shown;
            const item = grabbedItem(timeline, grab);
            timeline.announce(
              messages.grab({ items: grab.items, name: item?.label ?? item?.id ?? '', part: grab.part }),
            );
          }
          return true;
        },
      },
      grabStep: {
        run({ timeline, view }, args) {
          const current = active(timeline);
          if (!current) {
            return false;
          }
          const proposed = stepped(timeline, current, args, view);
          const next = proposed ? constrain(timeline, { ...proposed, items: current.items }) : null;
          if (!next || sameChange(next, current.change)) {
            if (!atLimit.has(timeline)) {
              timeline.announce(messages.limit());
            }
            atLimit.add(timeline);
            return true;
          }
          show(timeline, { ...current, change: next });
          atLimit.delete(timeline);
          const shown = shownGrab(timeline);
          if (shown) {
            announceStep(timeline, messages.step, {
              items: shown.grab.items,
              part: shown.grab.part,
              item: shown.item,
              time: shown.time,
              trackChanged: next.kind === 'move' && next.trackDelta !== 0,
            });
          }
          return true;
        },
      },
      drop: {
        run({ timeline }) {
          const current = active(timeline);
          if (!current) {
            return false;
          }
          const changes =
            current.change.delta !== 0 || (current.change.kind === 'move' && current.change.trackDelta !== 0);
          said.add(current);
          // A change that a beforeCommit hook stopped is said as a cancel: the Items are where they were.
          if (!timeline.commitPreview() && changes) {
            sayCancelled(timeline, current);
          } else {
            timeline.announce(messages.drop({ items: current.items }));
          }
          return true;
        },
      },
      cancelGrab,
    },
    bindings: grabBindings,
    // A grab whose Preview ends otherwise, as the DOM package ends it when the user turns to something else, or as a
    // Transaction ends it, is said as a cancel too. A commit is not a cancel: its Transaction comes before the listeners
    // of the Preview run, and marks the grab that they saw last as said.
    setup(timeline) {
      let shown = active(timeline);
      const stopCommits = timeline.on('transaction', () => {
        if (shown && !active(timeline)) {
          said.add(shown);
        }
      });
      const stopPreview = timeline.state.preview.subscribe(() => {
        const before = shown;
        shown = active(timeline);
        if (before && !shown && !said.has(before)) {
          sayCancelled(timeline, before);
        }
      });
      return () => {
        stopCommits();
        stopPreview();
      };
    },
  };
}
