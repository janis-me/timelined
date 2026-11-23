import { createReported } from './controlled';
import type { ViewInput } from './input';
import { atom, computed, type Readable } from './reactive';
import type { AnyItem } from './records';
import type { Tick } from './time-model';
import type { TimelineInstance } from './timeline';

export interface Viewport {
  /** The time at the left edge. */
  start: number;
  /** Px per time unit. */
  zoom: number;
}

/**
 * The Viewport is controlled when `viewport` is given: a pan or zoom then changes nothing itself.
 * It is reported to `onViewportChange`, and the owner passes the next Viewport back with `setOptions`.
 * Without it, a pan or zoom changes the Viewport and `onViewportChange` is still called.
 * Changes that follow each other without a pause, such as a pan and a zoom in one frame, build on the Viewport that was
 * last reported. A change after the owner passed a Viewport, changed or not, or after a pause, builds on the Viewport of the owner.
 *
 * `undefined` means the same as a missing option.
 */
export interface ViewOptions {
  viewport?: Viewport | undefined;
  onViewportChange?: ((viewport: Viewport) => void) | undefined;
  /** The Viewport to start with when it is not controlled. A start of 0 and a zoom of 0.1 without it. Read once. */
  defaultViewport?: Partial<Viewport> | undefined;
  /** The smallest distance between two ticks, in px. 8 without it. */
  minTickPx?: number | undefined;
  /** The smallest distance between two major ticks, which have a label, in px. 64 without it. */
  minLabelPx?: number | undefined;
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
    /** The width of the content area in px. 0 until it is measured. */
    readonly width: Readable<number>;
    /** The ticks of the visible times, in time order. Empty until the width is measured. */
    readonly ticks: Readable<readonly Tick[]>;
  };
  /** The px of a time from the left edge of the Viewport, rounded to a whole px. */
  timeToPx(time: number): number;
  geometry(item: AnyItem): ItemGeometry;
  /** Multiplies the zoom by `factor`. The time at `anchor`, in px from the left edge, stays where it is. */
  zoomBy(factor: number, anchor?: number): void;
  /** Moves the Viewport by `px`. A positive value moves it to later times. */
  panBy(px: number): void;
  /** The ids of the Items to render for a Track, in time order. `undefined` asks for the Items without a Track. */
  visibleItems(trackId: string | undefined): Readable<readonly string[]>;
  setWidth(px: number): void;
  /** Sets the given options and keeps the others. An option set to `undefined` is no longer given. */
  setOptions(options: ViewOptions): void;
  /** The entry for neutral input events. */
  input(event: ViewInput): void;
}

/** 100 px of a wheel, one notch of most mice, doubles or halves the zoom. */
const ZOOM_PER_WHEEL_PX = 0.01;

export function createView(timeline: TimelineInstance, initialOptions: ViewOptions = {}): View {
  let options = initialOptions;

  function limited(zoom: number): number {
    return Math.min(Math.max(zoom, options.minZoom ?? 0), options.maxZoom ?? Number.POSITIVE_INFINITY);
  }

  const viewport = atom<Viewport>(
    options.viewport ?? {
      start: options.defaultViewport?.start ?? 0,
      zoom: limited(options.defaultViewport?.zoom ?? 0.1),
    },
  );

  const width = atom(0);

  // What the owner of a controlled Viewport was last told. Kept until it passes a Viewport again, and at most
  // until the code that made the change is done: an owner that has not answered by then has rejected it.
  const reported = createReported<Viewport>();

  function change(next: Viewport): void {
    if (options.viewport === undefined) {
      viewport.set(next);
    } else {
      reported.set(next);
    }
    options.onViewportChange?.(next);
  }

  function timeToPx(time: number): number {
    const { start, zoom } = viewport.get();
    return Math.round((time - start) * zoom);
  }

  function zoomBy(factor: number, anchor = 0): void {
    const { start, zoom } = reported.get() ?? viewport.get();
    const next = limited(zoom * factor);
    if (next !== zoom) {
      change({ start: start + anchor / zoom - anchor / next, zoom: next });
    }
  }

  function panBy(px: number): void {
    const { start, zoom } = reported.get() ?? viewport.get();
    if (px !== 0) {
      change({ start: start + px / zoom, zoom });
    }
  }

  // State, so that the ticks follow a change of these options.
  const tickDistances = atom({ minTickPx: options.minTickPx ?? 8, minLabelPx: options.minLabelPx ?? 64 });

  const ticks = computed((): readonly Tick[] => {
    const { start, zoom } = viewport.get();
    const end = start + width.get() / zoom;
    return end === start
      ? []
      : timeline.timeModel.ticks({
          start,
          end,
          zoom,
          ...tickDistances.get(),
        });
  });

  const visibleItems = new Map<string | undefined, Readable<readonly string[]>>();

  return {
    timeline,
    state: { viewport, width, ticks },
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
    timeToPx,
    // Each edge is rounded on its own and the width is the difference, so Items that touch in time share an edge.
    geometry(item) {
      const x = timeToPx(item.start);
      return { x, width: item.duration === undefined ? 0 : timeToPx(item.start + item.duration) - x };
    },
    zoomBy,
    panBy,
    setWidth(px) {
      if (px !== width.get()) {
        width.set(px);
      }
    },
    setOptions(next) {
      options = { ...options, ...next };
      // Passing a Viewport, changed or not, is the answer of the owner to what it was told.
      if ('viewport' in next) {
        reported.clear();
      }
      const minTickPx = options.minTickPx ?? 8;
      const minLabelPx = options.minLabelPx ?? 64;
      const distances = tickDistances.get();
      if (distances.minTickPx !== minTickPx || distances.minLabelPx !== minLabelPx) {
        tickDistances.set({ minTickPx, minLabelPx });
      }
      const { start, zoom } = viewport.get();
      // An owner may pass a new object with the same values in every render.
      if (options.viewport && (options.viewport.start !== start || options.viewport.zoom !== zoom)) {
        viewport.set(options.viewport);
      }
    },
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
