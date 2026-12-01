import { type AnyItem, endOf, type GestureChange } from './records';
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

/** The ticks of the View at its current zoom, the same ones as the Ruler's. */
export function gridSnap(): SnapSource {
  return {
    key: 'grid',
    priority: -1,
    candidates: ({ view, range }) =>
      view.state.ticks
        .get()
        .map(tick => tick.time)
        .filter(time => time >= range.start && time <= range.end),
  };
}

/** The start and the end of every Item that does not move, on every Track. */
export function itemsSnap(): SnapSource {
  return {
    key: 'items',
    candidates({ timeline, range, items }) {
      const moving = new Set(items.map(item => item.id));
      return timeline.state.visibleTracks.get().flatMap(({ trackId }) =>
        timeline
          .queryRange(trackId, range.start, range.end)
          .filter(item => !moving.has(item.id))
          .flatMap(item => (item.duration === undefined ? [item.start] : [item.start, endOf(item)])),
      );
    },
  };
}

/** The current time of the Clock. */
export function playheadSnap(): SnapSource {
  return { key: 'playhead', candidates: ({ timeline }) => [timeline.now()] };
}

/**
 * The snap sources of the snapping Plugin, in this order: the edges of other Items (`itemsSnap()`), the Playhead
 * (`playheadSnap()`) and the grid (`gridSnap()`). Of two times with the same priority that are equally close, the one
 * from the earlier source wins.
 */
export const defaultSnapSources: readonly SnapSource[] = [itemsSnap(), playheadSnap(), gridSnap()];

/** The times of the edges that a change moves, after the change. */
function movingEdges(items: readonly AnyItem[], change: GestureChange): number[] {
  return items.flatMap(item => {
    const end = item.duration === undefined ? [] : [endOf(item)];
    if (change.kind === 'move') {
      return [item.start, ...end].map(time => time + change.delta);
    }
    return change.edge === 'start' ? [item.start + change.delta] : end.map(time => time + change.delta);
  });
}

/**
 * The change with its delta moved so that a moving edge and a candidate meet, when they are within `reach` in time,
 * with the snap, or `null` when nothing was within reach. The pair of the source with the highest priority wins, and of
 * those the closest one.
 */
export function snapped<TItem extends AnyItem>(
  sources: readonly SnapSource<TItem>[],
  change: GestureChange,
  reach: number,
  context: Omit<SnapContext<TItem>, 'range'>,
): { change: GestureChange; snap: Snap | null } {
  const edges = movingEdges(context.items, change);
  if (edges.length === 0) {
    return { change, snap: null };
  }
  // A loop and not a spread into Math.min: a Selection can hold more edges than a call can take arguments.
  let first = Number.POSITIVE_INFINITY;
  let last = Number.NEGATIVE_INFINITY;
  for (const edge of edges) {
    first = Math.min(first, edge);
    last = Math.max(last, edge);
  }
  const range = { start: first - reach, end: last + reach };
  let best: { priority: number; distance: number; edge: number; time: number; source: string } | null = null;
  for (const source of sources) {
    const priority = source.priority ?? 0;
    if (best && priority < best.priority) {
      continue;
    }
    for (const time of source.candidates({ ...context, range })) {
      for (const edge of edges) {
        const distance = Math.abs(time - edge);
        const wins = !best || priority > best.priority || distance < best.distance;
        if (distance <= reach && wins) {
          best = { priority, distance, edge, time, source: source.key };
        }
      }
    }
  }
  if (!best) {
    return { change, snap: null };
  }
  // A time unit is the smallest step of a drag, also when the candidate has a fraction. The time is where the edge lands.
  const delta = Math.round(change.delta + best.time - best.edge);
  return { change: { ...change, delta }, snap: { time: best.edge + delta - change.delta, source: best.source } };
}
