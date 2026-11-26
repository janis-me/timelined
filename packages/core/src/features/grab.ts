import { grabBindings } from '../bindings';
import { changed } from '../change';
import type { BaselineCommands } from '../commands';
import type { Plugin } from '../plugins';
import { batch } from '../reactive';
import type { AnyItem, Gesture, GestureChange } from '../records';
import type { TimelineInstance } from '../timeline';
import type { View } from '../view';
import { cancel, formatTime, grabbedItem, grabbedTime, keyStepFrom, takesChange, timeOfGrab } from './shared';

const groupOf = (timeline: TimelineInstance, current: Gesture): AnyItem[] =>
  current.ids.flatMap(id => timeline.getItem(id) ?? []);

/** The change for one Item of a group: an Item that may not change its Track moves in time only. */
function changeFor(timeline: TimelineInstance, item: AnyItem, change: GestureChange): GestureChange {
  return change.kind === 'move' && change.trackDelta !== 0 && !timeline.getItemOptions(item.id).trackChangeable
    ? { ...change, trackDelta: 0 }
    : change;
}

/** The Gesture of a grab after one key step, or `null` when the step cannot apply, such as up for an edge. */
function steppedGesture(
  timeline: TimelineInstance,
  current: Gesture,
  { direction, large = false }: BaselineCommands['grabStep'],
  view: View | null,
): GestureChange | null {
  if (direction === 'up' || direction === 'down') {
    const trackStep = direction === 'down' ? 1 : -1;
    return current.kind === 'move' ? { ...current, trackDelta: current.trackDelta + trackStep } : null;
  }
  // From where the Gesture alone puts the Item, not where a hook holds it, or a held Item would build up delta.
  const item = grabbedItem(timeline, current, false);
  if (!item) {
    return null;
  }
  const at = { ...item, ...changed(timeline.state.visibleTracks.get(), item, changeFor(timeline, item, current)) };
  const from = timeOfGrab(current, at);
  return { ...current, delta: current.delta + Math.round(keyStepFrom(timeline, view, from, direction, large) - from) };
}

/** Says what a grab is now: its start, or the part that was picked, or its step. */
function announceGrab(timeline: TimelineInstance, kind: 'grab' | 'part' | 'step', trackChanged = false): void {
  const current = timeline.state.gesture.get();
  const part = timeline.state.grab.get()?.part;
  const at = current ? grabbedTime(timeline, current) : null;
  if (!(current && part && at !== null)) {
    return;
  }
  const formatted = formatTime(timeline, at);
  if (kind === 'grab') {
    const item = grabbedItem(timeline, current, false);
    timeline.announce('grab', { items: groupOf(timeline, current), name: item?.label ?? item?.id ?? '', part });
  } else if (kind === 'part') {
    timeline.announce('part', { part, time: at, formatted });
  } else {
    const trackId = grabbedItem(timeline, current, true)?.trackId;
    const trackIndex = timeline.state.visibleTracks.get().findIndex(visibleTrack => visibleTrack.trackId === trackId);
    timeline.announce('step', {
      items: groupOf(timeline, current),
      part,
      time: at,
      formatted,
      trackIndex,
      trackChanged,
    });
  }
}

/** Moving and resizing with keys alone: grab a part, step it, and drop or cancel it, with the keys for it. */
export function grabPlugin(): Plugin {
  // Whether the last step of a grab stopped at a limit, for each Timeline, so the limit is said once and not on every
  // press.
  const atLimit = new WeakMap<TimelineInstance, boolean>();
  return {
    name: 'grab',
    commands: {
      grab: {
        run({ timeline }, { part = 'item' }) {
          // A grab moves or resizes as the Commands of the same name do: without them, as without editing, none.
          if (!((part === 'item' ? 'move' : 'resize') in timeline.commands)) {
            return false;
          }
          const change: GestureChange =
            part === 'item' ? { kind: 'move', delta: 0, trackDelta: 0 } : { kind: 'resize', edge: part, delta: 0 };
          const focused = timeline.state.focus.get()?.id;
          const { ids } = timeline.state.selection.get();
          // The grab is about the Item with the Focus, as a drag is about the Item under the pointer.
          const grabbed = (focused !== undefined && !ids.includes(focused) ? [focused] : ids).filter(id => {
            const item = timeline.getItem(id);
            return item === undefined || timeline.getItemOptions(id).selectable;
          });
          // Nothing changes, not even the Selection, when no grabbed Item can take the change.
          const canGrab = grabbed.some(id => {
            const item = timeline.getItem(id);
            return item !== undefined && takesChange(timeline, item, change);
          });
          if (!canGrab) {
            return false;
          }
          const before = timeline.state.selection.get();
          const switched = timeline.state.grab.get() !== null;
          batch(() => {
            timeline.setSelection({ kind: 'item', ids: [...grabbed] });
            // One Gesture cannot move and resize, so the part grabbed before is committed.
            if (switched) {
              timeline.commitGesture();
            } else {
              // A Gesture of a drag or of the app is not part of the grab, and a rejected grab must not keep it.
              timeline.setGesture(null);
            }
            timeline.setGesture(change, { grab: part });
            if (!timeline.state.gesture.get()) {
              timeline.setSelection(before);
            }
          });
          if (!timeline.state.grab.get()) {
            return false;
          }
          atLimit.set(timeline, false);
          announceGrab(timeline, switched ? 'part' : 'grab');
          return true;
        },
      },
      grabStep: {
        run({ timeline, view }, args) {
          const current = timeline.state.gesture.get();
          const grab = timeline.state.grab.get();
          if (!(current && grab)) {
            return false;
          }
          const next = steppedGesture(timeline, current, args, view);
          if (next) {
            timeline.setGesture(next, { grab: grab.part });
          }
          const after = timeline.state.gesture.get();
          // The Gesture keeps its object when nothing changed.
          if (after === current) {
            if (!atLimit.get(timeline)) {
              timeline.announce('limit', undefined);
            }
            atLimit.set(timeline, true);
          } else {
            atLimit.set(timeline, false);
            announceGrab(timeline, 'step', after?.kind === 'move' && after.trackDelta !== 0);
          }
          return true;
        },
      },
      drop: {
        run({ timeline }) {
          const current = timeline.state.gesture.get();
          if (!(current && timeline.state.grab.get())) {
            return false;
          }
          const group = groupOf(timeline, current);
          const at = grabbedTime(timeline, current, false);
          const changes = current.delta !== 0 || (current.kind === 'move' && current.trackDelta !== 0);
          // A change that a beforeCommit hook stopped is said as a cancel: the Items are where they were.
          if (!timeline.commitGesture() && changes && at !== null) {
            timeline.announce('cancel', { time: at, formatted: formatTime(timeline, at) });
          } else {
            timeline.announce('drop', { items: group });
          }
          return true;
        },
      },
      cancel,
    },
    bindings: grabBindings,
  };
}
