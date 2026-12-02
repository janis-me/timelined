import {
  type AnyItem,
  type Binding,
  batch,
  endOf,
  type Plugin,
  type PluginCommands,
  type PointerHandler,
  type TimelineInstance,
} from '@timelined/core';
import type { FocusCommands } from './focus';
import { itemOptionsOf } from './item-options';
import { isSelectable } from './shared';

/** The Commands of the selection Plugin. */
export interface SelectionCommands {
  /** Selects these Items alone. When it selects one Item, that Item is the anchor of the next range. */
  select: { ids: readonly string[] };
  /** Selects nothing. The next range has no anchor. */
  clearSelection: undefined;
  /** Selects every Item. The next range has no anchor. */
  selectAll: undefined;
  /**
   * Adds the Item with the Focus to the Selection, or takes it out when it is selected. An Item that it adds is the
   * anchor of the next range.
   */
  toggleSelection: undefined;
  /**
   * Selects the range from the anchor to an Item, the Item with the Focus without `to`, in place of the range that went
   * from the same anchor before. The anchor is the Item that a plain click, a plain arrow key or `toggleSelection` last
   * selected. Without one, it selects the Item alone. The range comes from the `range` option of `selectionPlugin`.
   */
  selectRange: { to?: string };
}

/** The Command of the focus Plugin that the selection Plugin runs, when it is there. */
type SelectionUses = Pick<FocusCommands, 'focus'>;

/** Enter toggles, Shift+Enter selects to the Focus. Shift and an arrow key are the focus Plugin's. */
const selectionBindings: readonly Binding<SelectionCommands>[] = [
  { key: 'Enter', command: 'toggleSelection' },
  { key: 'Shift+Enter', command: 'selectRange', args: {} },
  { key: 'Mod+a', command: 'selectAll' },
];

/**
 * A click on an Item selects it alone, with Mod it toggles it, and with Shift it selects the range from the anchor to
 * it. It also moves the Focus there. A click on empty space clears the Selection, unless Shift or Mod is held.
 */
const selectionPointer: PointerHandler<AnyItem, PluginCommands<SelectionCommands, SelectionUses>> = {
  click({ target, shift, mod }, { timeline, view }) {
    if (target.kind === 'empty') {
      if (!(shift || mod)) {
        timeline.run({ command: 'clearSelection' }, view);
      }
      return true;
    }
    if (target.kind !== 'item' && target.kind !== 'itemEdge') {
      return false;
    }
    const { id } = target;
    // The Item can be gone by now, for example when its element is still on the page for a moment.
    if (timeline.getItem(id)) {
      batch(() => {
        if ('focus' in timeline.commands) {
          timeline.run({ command: 'focus', args: { id } }, view);
        }
        if (shift) {
          timeline.run({ command: 'selectRange', args: { to: id } }, view);
        } else if (mod) {
          timeline.run({ command: 'toggleSelection' }, view);
        } else {
          timeline.run({ command: 'select', args: { ids: [id] } }, view);
        }
      });
    }
    return true;
  },
};

/** The Item that the next range starts from, and the range that last went from it. */
interface Anchor {
  id: string;
  range: readonly string[];
}

type Anchors = WeakMap<TimelineInstance, Anchor | null>;

/** The ids without the Items whose options keep them out of the Selection. An id that is not an Item stays. */
function selectable(timeline: TimelineInstance, ids: readonly string[]): string[] {
  return ids.filter(id => isSelectable(timeline, id));
}

/** Replaces the Selection. One Item is the anchor of the next range. */
function selectOnly(anchors: Anchors, timeline: TimelineInstance, ids: readonly string[]): void {
  const allowed = selectable(timeline, ids);
  const [only] = allowed;
  anchors.set(timeline, allowed.length === 1 && only !== undefined ? { id: only, range: [only] } : null);
  timeline.setSelection({ kind: 'item', ids: allowed });
}

/** The ids of a range of the Selection from one Item to another, as a Shift-click or Shift and an arrow key select. */
export type SelectionRange = (context: { from: AnyItem; to: AnyItem; timeline: TimelineInstance }) => readonly string[];

/**
 * The Items of a range by default: the ones in the time span from the start of the earlier to the end of the later,
 * on the Tracks from the one of `from` to the one of `to`, with both of them.
 */
export const defaultSelectionRange: SelectionRange = ({ from, to, timeline }) => {
  if (from.id === to.id) {
    return [from.id];
  }
  const visible = timeline.state.visibleTracks.get();
  const fromIndex = visible.findIndex(visibleTrack => visibleTrack.trackId === from.trackId);
  const toIndex = visible.findIndex(visibleTrack => visibleTrack.trackId === to.trackId);
  const first = Math.min(fromIndex, toIndex);
  const last = Math.max(fromIndex, toIndex);
  if (first === -1) {
    return [from.id, to.id];
  }
  const start = Math.min(from.start, to.start);
  const end = Math.max(endOf(from), endOf(to));
  const inside = (item: AnyItem) =>
    item.duration === undefined
      ? item.start >= start && item.start <= end
      : item.start < end && item.start + item.duration > start;
  const ids = visible
    .slice(first, last + 1)
    .flatMap(({ trackId }) => timeline.queryRange(trackId, start, end).filter(inside))
    .map(item => item.id);
  return [...new Set([from.id, ...ids, to.id])];
};

/** The options of `selectionPlugin`. */
export interface SelectionOptions {
  /** Gives the Items of a range, `defaultSelectionRange` without it. */
  range?: SelectionRange | undefined;
}

/**
 * Selecting Items: one, every one, a toggle and a range, by click and with the keys for them. Each Timeline gets its own
 * anchor, also from one Plugin object.
 */
export function selectionPlugin({
  range = defaultSelectionRange,
}: SelectionOptions = {}): Plugin<AnyItem, SelectionCommands, SelectionUses> {
  const anchors: Anchors = new WeakMap();
  // The ids of each Selection as a set, made once for all its Items.
  const selectedSets = new WeakMap<readonly string[], ReadonlySet<string>>();
  const rangeOf = (timeline: TimelineInstance, from: AnyItem, to: AnyItem): string[] =>
    selectable(timeline, range({ from, to, timeline }));
  return {
    name: 'selection',
    itemAttributes(item, timeline) {
      if (!itemOptionsOf(timeline, item.id).selectable) {
        return {};
      }
      const { ids } = timeline.state.selection.get();
      let selected = selectedSets.get(ids);
      if (!selected) {
        selected = new Set(ids);
        selectedSets.set(ids, selected);
      }
      // Without aria-selected, a cell of a grid cannot be selected.
      return { 'data-selectable': '', 'aria-selected': String(selected.has(item.id)) };
    },
    commands: {
      select: {
        run({ timeline }, { ids }) {
          selectOnly(anchors, timeline, ids);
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
            selectOnly(anchors, timeline, [target.id]);
            return true;
          }
          const from = timeline.getItem(anchor.id);
          const { ids: current } = timeline.state.selection.get();
          if (!from) {
            // An anchor that is gone, for example removed, gives way to the target, and the Selection stays.
            const added = selectable(timeline, [target.id]);
            anchors.set(timeline, added.length === 0 ? null : { id: target.id, range: added });
            timeline.setSelection({ kind: 'item', ids: [...new Set([...current, ...added])] });
            return true;
          }
          const before = new Set(anchor.range);
          const ids = rangeOf(timeline, from, target);
          anchors.set(timeline, { id: from.id, range: ids });
          const kept = current.filter(id => !before.has(id));
          timeline.setSelection({ kind: 'item', ids: [...new Set([...kept, ...ids])] });
          return true;
        },
      },
    },
    bindings: selectionBindings,
    pointerHandlers: [selectionPointer],
  };
}
