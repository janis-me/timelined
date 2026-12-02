import type { AnyItem, GestureChange, VisibleTrack } from '@timelined/core';
import type { EditorItemOptions } from './item-options';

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
