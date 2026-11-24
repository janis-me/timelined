import type { AnyItem, VisibleTrack } from './records';

/** What a move changes on an Item. It stays on its Track when the Track delta leads off the Tracks. */
export function moved(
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
