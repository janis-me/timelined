import type { ViewInput } from './input';
import { atom, computed, type Readable } from './reactive';
import type { AnyItem } from './records';
import type { TimelineInstance } from './timeline';

export interface Viewport {
  /** The time at the left edge. */
  start: number;
  /** Px per time unit. */
  zoom: number;
}

/** `undefined` means the same as a missing option. */
export interface ViewOptions {
  defaultStart?: number | undefined;
  defaultZoom?: number | undefined;
  /** In px per time unit. Without it the zoom has no lower limit. */
  minZoom?: number | undefined;
  /** In px per time unit. Without it the zoom has no upper limit. */
  maxZoom?: number | undefined;
}

export interface ItemGeometry {
  /** Px from the left edge of the Viewport. */
  x: number;
  /** 0 for a Point. */
  width: number;
}

/** One window onto a Timeline. */
export interface View {
  readonly timeline: TimelineInstance;
  readonly state: {
    readonly viewport: Readable<Viewport>;
  };
  geometry(item: AnyItem): ItemGeometry;
  /** Multiplies the zoom by `factor`. The time at `anchor`, in px from the left edge, stays where it is. */
  zoomBy(factor: number, anchor?: number): void;
  /** Moves the Viewport by `px`. A positive value moves it to later times. */
  panBy(px: number): void;
  /** The ids of the Items to render for a Track, in time order. `undefined` asks for the Items without a Track. */
  visibleItems(trackId: string | undefined): Readable<readonly string[]>;
  /** The entry for neutral input events. */
  input(event: ViewInput): void;
}

/** 100 px of a wheel, one notch of most mice, doubles or halves the zoom. */
const ZOOM_PER_WHEEL_PX = 0.01;

export function createView(timeline: TimelineInstance, options: ViewOptions = {}): View {
  function limited(zoom: number): number {
    return Math.min(Math.max(zoom, options.minZoom ?? 0), options.maxZoom ?? Number.POSITIVE_INFINITY);
  }

  const viewport = atom<Viewport>({ start: options.defaultStart ?? 0, zoom: limited(options.defaultZoom ?? 0.1) });

  // Each edge is rounded on its own and the width is the difference, so Items that touch in time share an edge.
  function edge(time: number): number {
    const { start, zoom } = viewport.get();
    return Math.round((time - start) * zoom);
  }

  function zoomBy(factor: number, anchor = 0): void {
    const { start, zoom } = viewport.get();
    const next = limited(zoom * factor);
    if (next !== zoom) {
      viewport.set({ start: start + anchor / zoom - anchor / next, zoom: next });
    }
  }

  function panBy(px: number): void {
    const { start, zoom } = viewport.get();
    if (px !== 0) {
      viewport.set({ start: start + px / zoom, zoom });
    }
  }

  const visibleItems = new Map<string | undefined, Readable<readonly string[]>>();

  return {
    timeline,
    state: { viewport },
    visibleItems(trackId) {
      let ids = visibleItems.get(trackId);
      if (!ids) {
        // A list with the same ids stays the same array, so what renders it does not render again.
        ids = computed(
          () =>
            [...timeline.state.items.get().values()]
              .filter(item => item.trackId === trackId)
              .sort((a, b) => a.start - b.start)
              .map(item => item.id),
          (current, next) => current.length === next.length && current.every((id, index) => id === next[index]),
        );
        visibleItems.set(trackId, ids);
      }
      return ids;
    },
    geometry(item) {
      const x = edge(item.start);
      return { x, width: item.duration === undefined ? 0 : edge(item.start + item.duration) - x };
    },
    zoomBy,
    panBy,
    input(event) {
      if (event.type === 'pan') {
        panBy(event.px);
      } else if (event.type === 'zoom') {
        zoomBy(2 ** (-event.delta * ZOOM_PER_WHEEL_PX), event.x);
      } else if (event.target.kind === 'item') {
        timeline.commands.select({ ids: [event.target.id] });
      } else {
        timeline.commands.clearSelection();
      }
    },
  };
}
