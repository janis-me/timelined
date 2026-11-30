import type { Binding } from '../bindings';
import { checkFinite, checkInteger } from '../check';
import type { CommandDef } from '../commands';
import { defaultConstraints } from '../constraints';
import { constrain, itemsTaking, writeChange } from '../edit-rules';
import type { Plugin } from '../plugins';
import type { PointerHandler } from '../pointer';
import { batch } from '../reactive';
import type { AnyItem, GestureChange } from '../records';
import { snapped } from '../snapping';
import type { TimelineInstance } from '../timeline';
import type { Transaction } from '../transaction';
import { formatTime, keyStepFrom, runIfThere, selectedItems } from './shared';

/** Makes a move or a resize of the selected Items at once, after the Constraints, as the commit of a drag would. */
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

const ids = (items: readonly AnyItem[]): string[] => items.map(item => item.id);

/** Ends the Preview without a change: of a drag, or one of the app. */
const cancel: CommandDef<undefined> = {
  run({ timeline }) {
    if (!timeline.state.preview.get()) {
      return false;
    }
    timeline.setPreview(null);
    return true;
  },
};

/** Alt and an arrow key move the selected Items: up and down to another Track, left and right by a key step. */
const editingBindings: readonly Binding[] = [
  ...(['ArrowUp', 'ArrowDown'] as const).map(
    (key, down): Binding => ({ key: `Alt+${key}`, command: 'move', args: { trackDelta: down ? 1 : -1 } }),
  ),
  ...(['ArrowLeft', 'ArrowRight'] as const).flatMap((key, later): Binding[] => {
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
 * a Point has nothing to resize. The drag snaps as the View says, to the snap sources of the Timeline. It is about the
 * Items it started with, and goes on only while the Preview is the one it set last.
 */
function dragHandler(drags: { write: unknown }): PointerHandler {
  return {
    drag({ target, time, trackIndex }, { timeline, view, snap }) {
      if (target.kind !== 'item' && target.kind !== 'itemEdge') {
        return null;
      }
      const item = timeline.getItem(target.id);
      if (!item || (target.kind === 'itemEdge' && item.duration === undefined)) {
        return null;
      }
      const { id } = target;
      // Only the selection Plugin selects: without it, a drag on another Item would drag the selected ones.
      if (!(timeline.state.selection.get().ids.includes(id) || 'select' in timeline.commands)) {
        return null;
      }
      const start: GestureChange =
        target.kind === 'item'
          ? { kind: 'move', delta: 0, trackDelta: 0 }
          : { kind: 'resize', edge: target.edge, delta: 0 };
      const command = start.kind;
      let items: AnyItem[] = [];
      let shown: GestureChange | null = null;
      batch(() => {
        runIfThere(timeline, view, { command: 'focus', args: { id } });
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
      function show(change: GestureChange): void {
        const write = writeChange(timeline, ids(items), change);
        timeline.setPreview({ ids: ids(items), write, meta: { source: 'user', command } });
        // After setPreview, which throws for a write that throws and keeps the Preview before.
        drags.write = write;
      }
      const ours = (): boolean => timeline.state.preview.get()?.write === drags.write;
      // The start is kept as a time, so a pan or a zoom during the drag does not move the grab.
      let trackDelta = 0;
      return {
        move(at) {
          if (!ours()) {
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
          const reach = snap.reach(at.mod);
          const result =
            reach === null
              ? { change, snap: null }
              : snapped(timeline.state.config.get().snapSources, change, reach, { timeline, view, items });
          const next = constrain(timeline, { ...result.change, items });
          // A rejected change keeps the last one that was allowed.
          if (next) {
            batch(() => {
              show(next);
              // The snap time counts only when the Constraints left it in reach.
              snap.show(next.delta === result.change.delta ? result.snap : null);
            });
          }
          return true;
        },
        end() {
          if (ours()) {
            timeline.commitPreview();
          }
          drags.write = null;
        },
        cancel() {
          if (ours()) {
            timeline.setPreview(null);
          }
          drags.write = null;
        },
      };
    },
  };
}

/** Moving, resizing, splitting and removing the selected Items, with the keys and the Constraints for it. */
export function editingPlugin(): Plugin {
  // The write of the drag in progress, so the drag knows its Preview from one that replaced it.
  const drags: { write: unknown } = { write: null };
  return {
    name: 'editing',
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
          const group = itemsTaking(timeline, { kind: 'move', delta: 0, trackDelta: 0 });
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
          const inside = (time: number) => (item: AnyItem) =>
            item.duration !== undefined && item.start < time && time < item.start + item.duration;
          const group = selectedItems(timeline).filter(item => {
            const { splittable, selectable } = timeline.getItemOptions(item.id);
            return inside(at)(item) && splittable && selectable;
          });
          if (group.length === 0) {
            return false;
          }
          const next = constrain(timeline, { kind: 'split', at, items: group });
          const cut = next ? group.filter(inside(next.at)) : [];
          if (next && cut.length > 0) {
            timeline.transact(tx => {
              for (const item of cut) {
                tx.splitItem(item.id, next.at);
              }
            });
          }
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
    pointerHandlers: [dragHandler(drags)],
    constraints: defaultConstraints,
  };
}
