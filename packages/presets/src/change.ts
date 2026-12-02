import type { AnyItem, VisibleTrack } from '@timelined/core';
import type { EditorItemOptions } from './item-options';

/**
 * A move or a resize of the selected Items, as the Commands of the same names do. A move takes the selected Items by
 * `delta` in time and by `trackDelta` Tracks. A resize moves one edge of each selected Item that has a duration by
 * `delta`.
 */
export type GestureChange =
  | { kind: 'move'; delta: number; trackDelta: number }
  | { kind: 'resize'; edge: 'start' | 'end'; delta: number };

/** What the split Command does: it cuts each selected Item that `at` is inside into two at that time. */
export interface SplitChange {
  kind: 'split';
  at: number;
}

/**
 * Whether the options of an Item allow a change, and for a resize, whether it has a duration. An Item that is not
 * selectable takes no change, also when it was selected before its options said so.
 */
export function takesChange(item: AnyItem, options: EditorItemOptions, change: GestureChange): boolean {
  if (!options.selectable) {
    return false;
  }
  if (change.kind === 'move') {
    return options.movable;
  }
  return item.duration !== undefined && (options.resizable === 'both' || options.resizable === change.edge);
}

/** What a change does to an Item. A resize of a Point changes nothing. */
export function changed(
  visibleTracks: readonly VisibleTrack[],
  item: AnyItem,
  change: GestureChange,
): Partial<Pick<AnyItem, 'start' | 'duration' | 'trackId'>> {
  if (change.kind === 'move') {
    return moved(visibleTracks, item, change.delta, change.trackDelta);
  }
  if (item.duration === undefined) {
    return {};
  }
  return change.edge === 'end'
    ? { duration: item.duration + change.delta }
    : { start: item.start + change.delta, duration: item.duration - change.delta };
}

/** What a move changes on an Item. It stays on its Track when the Track delta leads off the Tracks. */
function moved(
  visibleTracks: readonly VisibleTrack[],
  item: AnyItem,
  delta: number,
  trackDelta: number,
): Pick<AnyItem, 'start' | 'trackId'> {
  if (trackDelta === 0) {
    return { start: item.start + delta };
  }
  const index = visibleTracks.findIndex(visibleTrack => visibleTrack.trackId === item.trackId);
  const trackId = index === -1 ? undefined : visibleTracks[index + trackDelta]?.trackId;
  return { start: item.start + delta, ...(trackId !== undefined && { trackId }) };
}
