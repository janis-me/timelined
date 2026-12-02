import type { AnyItem } from './records';
import type { TimelineInstance } from './timeline';
import type { TimeRange, View } from './view';

/** What a snap source gets to give its times. New fields may be added to the context. */
export interface SnapContext<TItem extends AnyItem = AnyItem> {
  /** The Timeline of the drag. */
  timeline: TimelineInstance<TItem>;
  /** The View of the drag. Its zoom decides how far in time the reach in px is. */
  view: View;
  /** The times around the edges that move, as far as the reach goes. Only candidates in it can win. */
  range: TimeRange;
  /** The Items that move. Their own edges are no candidates. */
  items: readonly TItem[];
}

/** Where a drag snapped: the time where the edge is, and the key of the source of that time. */
export interface Snap {
  /** Where the edge that snapped is, after the snap. */
  time: number;
  /** The `key` of the snap source that gave the time. */
  source: string;
}

/** Gives times that a drag snaps to when an edge that moves comes close to one of them. */
export interface SnapSource<TItem extends AnyItem = AnyItem> {
  /** Names the source, so a list can replace one of the defaults. */
  key: string;
  /**
   * A time of a source with a higher priority wins over a closer time of one with a lower priority, when both are within
   * reach. 0 without it. The grid has -1, so it counts only when no edge or Playhead is within reach.
   */
  priority?: number;
  /** The times to snap to, in the unit of the TimeModel. Times outside `context.range` are ignored. */
  candidates(context: SnapContext<TItem>): readonly number[];
}
