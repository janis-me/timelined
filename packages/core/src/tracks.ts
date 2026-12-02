import { byOrder, type OrderKey, orderAfter, orderBetween } from './order';
import type { Track, VisibleTrack } from './records';

/**
 * The Tracks in display order, each after its parent, without the Tracks below a collapsed one. Without Tracks it is
 * the one implicit Track, which has no `trackId`.
 */
export function toVisibleTracks(tracks: ReadonlyMap<string, Track>): VisibleTrack[] {
  if (tracks.size === 0) {
    return [{ trackId: undefined, level: 1 }];
  }
  const children = new Map<string | undefined, Track[]>();
  for (const track of tracks.values()) {
    const siblings = children.get(track.parentId) ?? [];
    siblings.push(track);
    children.set(track.parentId, siblings);
  }
  const visibleTracks: VisibleTrack[] = [];
  const add = (parentId: string | undefined, level: number): void => {
    for (const track of byOrder(children.get(parentId) ?? [])) {
      const parent = children.has(track.id);
      visibleTracks.push({ trackId: track.id, level, ...(parent && { expanded: !track.collapsed }) });
      if (!track.collapsed) {
        add(track.id, level + 1);
      }
    }
  };
  add(undefined, 1);
  return visibleTracks;
}

/**
 * The Tracks, where each one without an order key gets one after the highest key of its siblings so far, and below the
 * key of the next sibling that has one. When that next key is not above, it gets one after every key of its siblings,
 * so no two siblings share a key.
 */
export function withOrder(tracks: readonly Track[]): Track[] {
  const highest = new Map<string | undefined, OrderKey>();
  return tracks.map((track, index) => {
    const last = highest.get(track.parentId);
    let order = track.order;
    if (order === undefined) {
      const next = tracks
        .slice(index + 1)
        .find(other => other.parentId === track.parentId && other.order !== undefined);
      order =
        next?.order !== undefined && (last === undefined || next.order > last)
          ? orderBetween(last, next.order)
          : orderAfter([last, ...tracks.filter(other => other.parentId === track.parentId).map(other => other.order)]);
    }
    if (last === undefined || order > last) {
      highest.set(track.parentId, order);
    }
    return track.order === undefined ? { ...track, order } : track;
  });
}
