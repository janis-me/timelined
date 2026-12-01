import type { AnyItem, VisibleTrack } from './records';

/** Where the Focus moves: to the Item before or after in time, or to a Track above or below. */
export type FocusDirection = 'previous' | 'next' | 'up' | 'down';

/**
 * The Item that the Focus moves to from `current`, or undefined when there is none in that direction.
 * Without a current Item it is the first Item. `itemsOf` gives the Items of a Track in time order.
 */
export function neighbourOf<TItem extends AnyItem>(
  visibleTracks: readonly VisibleTrack[],
  itemsOf: (trackId: string | undefined) => TItem[],
  current: TItem | undefined,
  direction: FocusDirection,
): TItem | undefined {
  if (!current) {
    return visibleTracks.map(visibleTrack => itemsOf(visibleTrack.trackId)[0]).find(first => first !== undefined);
  }
  if (direction === 'previous' || direction === 'next') {
    const onTrack = itemsOf(current.trackId);
    return onTrack[onTrack.indexOf(current) + (direction === 'next' ? 1 : -1)];
  }
  const step = direction === 'down' ? 1 : -1;
  const own = visibleTracks.findIndex(visibleTrack => visibleTrack.trackId === current.trackId);
  for (let index = own + step; own >= 0 && visibleTracks[index]; index += step) {
    const candidates = itemsOf(visibleTracks[index]?.trackId);
    const atSameTime = candidates.findLast(
      item => item.start <= current.start && item.start + (item.duration ?? 0) >= current.start,
    );
    const closest = candidates.reduce<TItem | undefined>(
      (best, item) =>
        best && Math.abs(best.start - current.start) <= Math.abs(item.start - current.start) ? best : item,
      undefined,
    );
    if (atSameTime ?? closest) {
      return atSameTime ?? closest;
    }
  }
  return undefined;
}
