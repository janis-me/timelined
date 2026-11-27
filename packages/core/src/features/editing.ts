import { editingBindings } from '../bindings';
import { checkFinite, checkInteger } from '../check';
import { constrained, defaultConstraints } from '../constraints';
import type { Plugin } from '../plugins';
import { batch } from '../reactive';
import type { AnyItem } from '../records';
import { cancel, canTake, formatTime, keyStepFrom, selectedItems } from './shared';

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
    constraints: defaultConstraints,
  };
}
