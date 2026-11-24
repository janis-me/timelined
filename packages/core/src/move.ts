import type { AnyItem, VisibleTrack } from './records';

/** The Track delta that keeps a whole group of Items on Tracks. 0 when one of them is on a Track that is not visible. */
export function limitedTrackDelta(
  visibleTracks: readonly VisibleTrack[],
  group: readonly AnyItem[],
  trackDelta: number,
): number {
  const indexOf = new Map(visibleTracks.map((visibleTrack, index) => [visibleTrack.trackId, index]));
  // A loop and not a spread into Math.min: a Selection can hold more Items than a call can take arguments.
  let lowest = Number.POSITIVE_INFINITY;
  let highest = Number.NEGATIVE_INFINITY;
  for (const item of group) {
    const index = indexOf.get(item.trackId);
    if (index === undefined) {
      return 0;
    }
    lowest = Math.min(lowest, index);
    highest = Math.max(highest, index);
  }
  return group.length === 0 ? 0 : Math.max(-lowest, Math.min(visibleTracks.length - 1 - highest, trackDelta));
}

/** What a move changes on an Item. The Track delta has to be limited already. */
export function moved(
  visibleTracks: readonly VisibleTrack[],
  item: AnyItem,
  delta: number,
  trackDelta: number,
): Pick<AnyItem, 'start' | 'trackId'> {
  const trackId =
    trackDelta === 0
      ? undefined
      : visibleTracks[visibleTracks.findIndex(visibleTrack => visibleTrack.trackId === item.trackId) + trackDelta]
          ?.trackId;
  return { start: item.start + delta, ...(trackId !== undefined && { trackId }) };
}
