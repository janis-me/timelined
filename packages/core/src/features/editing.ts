import { editingBindings } from '../bindings';
import { checkFinite, checkInteger } from '../check';
import { constrained, defaultConstraints } from '../constraints';
import type { Plugin } from '../plugins';
import type { PointerHandler } from '../pointer';
import { batch } from '../reactive';
import type { AnyItem, GestureChange } from '../records';
import { snapped } from '../snapping';
import { cancel, canTake, formatTime, keyStepFrom, runIfThere, selectedItems } from './shared';

/**
 * A drag on an Item moves the selected Items, and one on an edge resizes them at that edge, as a Gesture that commits
 * when the drag ends. The Item is selected first, unless it is selected already. An edge of a Point has nothing to
 * resize. The drag snaps as the View says, to the snap sources of the Timeline.
 */
const editingPointer: PointerHandler = {
  drag({ target, time, trackIndex }, { timeline, view, snap }) {
    if (target.kind !== 'item' && target.kind !== 'itemEdge') {
      return null;
    }
    const item = timeline.getItem(target.id);
    if (!item || (target.kind === 'itemEdge' && item.duration === undefined)) {
      // A drag that does not start must not leave a Gesture from before it, which nothing would end.
      timeline.setGesture(null);
      return null;
    }
    const { id } = target;
    batch(() => {
      runIfThere(timeline, view, { command: 'focus', args: { id } });
      if (!timeline.state.selection.get().ids.includes(id)) {
        timeline.run({ command: 'select', args: { ids: [id] } }, view);
      }
      // A rejected start keeps the last Gesture, which must not be one from before this drag.
      timeline.setGesture(null);
      timeline.setGesture(
        target.kind === 'item'
          ? { kind: 'move', delta: 0, trackDelta: 0 }
          : { kind: 'resize', edge: target.edge, delta: 0 },
      );
    });
    // Without a Gesture, because a Constraint rejected it, the press stays a click.
    if (!timeline.state.gesture.get()) {
      return null;
    }
    // The start is kept as a time, so a pan or a zoom during the drag does not move the grab.
    let trackDelta = 0;
    return {
      move(at) {
        const current = timeline.state.gesture.get();
        // The Gesture can be over before the pointer is released: the cancel Command ends it.
        if (!current) {
          return false;
        }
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
        const all = timeline.state.items.get();
        const items = current.ids.flatMap(moving => all.get(moving) ?? []);
        const reach = snap.reach(at.mod);
        const result =
          reach === null
            ? { change, snap: null }
            : snapped(timeline.state.config.get().snapSources, change, reach, { timeline, view, items });
        batch(() => {
          timeline.setGesture(result.change);
          // The snap time counts only when the Constraints left it in reach.
          const reached = timeline.state.gesture.get()?.delta === result.change.delta;
          snap.show(reached ? result.snap : null);
        });
        return true;
      },
      end() {
        timeline.commitGesture({ source: 'user', command: target.kind === 'item' ? 'move' : 'resize' });
      },
      cancel() {
        timeline.setGesture(null);
      },
    };
  },
};

/** Moving, resizing, splitting and removing the selected Items, with the keys and the Constraints for it. */
export function editingPlugin(): Plugin {
  return {
    name: 'editing',
    commands: {
      move: {
        run({ timeline }, { delta = 0, trackDelta = 0 }) {
          checkFinite('The delta of a move', delta);
          checkInteger('The Track delta of a move', trackDelta);
          return timeline.commitChange({ kind: 'move', delta, trackDelta }) !== false;
        },
      },
      resize: {
        run({ timeline }, { edge, delta }) {
          checkFinite('The delta of a resize', delta);
          return timeline.commitChange({ kind: 'resize', edge, delta }) !== false;
        },
      },
      nudge: {
        run({ timeline, view }, { direction, large = false }) {
          const group = selectedItems(timeline).filter(item =>
            canTake(timeline, item, { kind: 'move', delta: 0, trackDelta: 0 }),
          );
          const focused = timeline.state.focus.get()?.id;
          const reference = group.find(item => item.id === focused) ?? group[0];
          if (!reference) {
            return false;
          }
          const to = keyStepFrom(timeline, view, reference.start, direction, large);
          const done = timeline.commitChange({ kind: 'move', delta: to - reference.start, trackDelta: 0 });
          // Said from the Transaction and not from the Items, which an owner of controlled Items passes back later.
          const moved = done ? done.items.updated[reference.id] : undefined;
          if (moved && moved[1].start !== moved[0].start) {
            const at = moved[1].start;
            const trackIndex = timeline.state.visibleTracks
              .get()
              .findIndex(visibleTrack => visibleTrack.trackId === reference.trackId);
            timeline.announce('step', {
              items: group,
              part: 'item',
              time: at,
              formatted: formatTime(timeline, at),
              trackIndex,
              trackChanged: false,
            });
          } else {
            timeline.announce('limit', undefined);
          }
          return true;
        },
      },
      split: {
        run({ timeline }, { at = timeline.now() }) {
          checkFinite('The time of a split', at);
          const inside = (cut: number) => (item: AnyItem) =>
            item.duration !== undefined && item.start < cut && cut < item.start + item.duration;
          const group = selectedItems(timeline).filter(item => {
            const { splittable, selectable } = timeline.getItemOptions(item.id);
            return inside(at)(item) && splittable && selectable;
          });
          if (group.length === 0) {
            return false;
          }
          const next = constrained(
            timeline.state.config.get().constraints,
            { kind: 'split', at, items: group },
            { timeline },
          );
          batch(() => {
            timeline.setGesture(null);
            const cut = next ? group.filter(inside(next.at)) : [];
            if (next && cut.length > 0) {
              timeline.transact(tx => {
                for (const item of cut) {
                  tx.splitItem(item.id, next.at);
                }
              });
            }
          });
          return true;
        },
      },
      remove: {
        run({ timeline }) {
          const removable = selectedItems(timeline).filter(item => {
            const { removable: canRemove, selectable } = timeline.getItemOptions(item.id);
            return canRemove && selectable;
          });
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
    pointerHandlers: [editingPointer],
    constraints: defaultConstraints,
  };
}
