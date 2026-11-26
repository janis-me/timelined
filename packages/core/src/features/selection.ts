import { selectionBindings } from '../bindings';
import type { Plugin } from '../plugins';
import type { AnyItem } from '../records';
import type { TimelineInstance } from '../timeline';

/** The Item that the next range starts from, and the range that last went from it. */
interface Anchor {
  id: string;
  range: readonly string[];
}

const anchors = new WeakMap<TimelineInstance, Anchor | null>();

/** The ids without the Items whose options keep them out of the Selection. An id that is not an Item stays. */
function selectable(timeline: TimelineInstance, ids: readonly string[]): string[] {
  return ids.filter(id => timeline.getItem(id) === undefined || timeline.getItemOptions(id).selectable);
}

/** Replaces the Selection. One Item is the anchor of the next range. */
function selectOnly(timeline: TimelineInstance, ids: readonly string[]): void {
  const allowed = selectable(timeline, ids);
  const [only] = allowed;
  anchors.set(timeline, allowed.length === 1 && only !== undefined ? { id: only, range: [only] } : null);
  timeline.setSelection({ kind: 'item', ids: allowed });
}

/**
 * The Items of a range by default: the ones in the time span from the start of the earlier to the end of the later,
 * on the Tracks from the one of `from` to the one of `to`, with both of them.
 */
function defaultRange(timeline: TimelineInstance, from: AnyItem, to: AnyItem): string[] {
  const visible = timeline.state.visibleTracks.get();
  const indexOf = (item: AnyItem) => visible.findIndex(visibleTrack => visibleTrack.trackId === item.trackId);
  const [first, last] = [indexOf(from), indexOf(to)].sort((x, y) => x - y) as [number, number];
  if (first === -1) {
    return [from.id, to.id];
  }
  const start = Math.min(from.start, to.start);
  const end = Math.max(from.start + (from.duration ?? 0), to.start + (to.duration ?? 0));
  const inside = (item: AnyItem) =>
    item.duration === undefined
      ? item.start >= start && item.start <= end
      : item.start < end && item.start + item.duration > start;
  const ids = visible
    .slice(first, last + 1)
    .flatMap(({ trackId }) => timeline.queryRange(trackId, start, end).filter(inside))
    .map(item => item.id);
  return [...new Set([from.id, ...ids, to.id])];
}

/** The ids of a range of the Selection from one Item to another, from the `selectionRange` option or the default. */
function rangeOf(timeline: TimelineInstance, from: AnyItem, to: AnyItem): string[] {
  const { selectionRange } = timeline.getOptions();
  return selectable(
    timeline,
    selectionRange ? selectionRange({ from, to, timeline }) : defaultRange(timeline, from, to),
  );
}

/** Selecting Items: one, every one, a toggle and a range, with the keys for them. */
export const selectionPlugin: Plugin = {
  name: 'selection',
  commands: {
    select: {
      run({ timeline }, { ids }) {
        selectOnly(timeline, ids);
      },
    },
    clearSelection: {
      run({ timeline }) {
        anchors.set(timeline, null);
        timeline.setSelection({ kind: 'item', ids: [] });
      },
    },
    selectAll: {
      run({ timeline }) {
        anchors.set(timeline, null);
        timeline.setSelection({ kind: 'item', ids: selectable(timeline, [...timeline.state.items.get().keys()]) });
      },
    },
    toggleSelection: {
      run({ timeline }) {
        const id = timeline.state.focus.get()?.id;
        const { ids } = timeline.state.selection.get();
        if (id === undefined || selectable(timeline, [id]).length === 0) {
          return false;
        }
        if (ids.includes(id)) {
          timeline.setSelection({ kind: 'item', ids: ids.filter(other => other !== id) });
        } else {
          anchors.set(timeline, { id, range: [id] });
          timeline.setSelection({ kind: 'item', ids: [...ids, id] });
        }
        return true;
      },
    },
    selectRange: {
      run({ timeline }, { to = timeline.state.focus.get()?.id }) {
        const target = to === undefined ? undefined : timeline.getItem(to);
        if (!target) {
          return false;
        }
        const anchor = anchors.get(timeline);
        if (!anchor) {
          selectOnly(timeline, [target.id]);
          return true;
        }
        // An anchor that is gone, for example removed, gives way to the target, and the Selection stays.
        const from = timeline.getItem(anchor.id) ?? target;
        const before = new Set(anchor.range);
        const range = rangeOf(timeline, from, target);
        anchors.set(timeline, { id: from.id, range });
        const kept = timeline.state.selection.get().ids.filter(id => !before.has(id));
        timeline.setSelection({ kind: 'item', ids: [...new Set([...kept, ...range])] });
        return true;
      },
    },
  },
  bindings: selectionBindings,
};
