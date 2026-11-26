import { findBinding, type KeyPress } from './bindings';
import { checkAboveZero, checkAtMost, checkFinite, checkNotNegative, checkPositive } from './check';
import type { CommandCall } from './commands';
import { createReported } from './controlled';
import type { Target, ViewInput } from './input';
import { atom, batch, computed, type Readable } from './reactive';
import type { AnyItem, GestureChange } from './records';
import { type Snap, snapped } from './snapping';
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
  /** How far the window reaches past the visible times on each side, in widths of the content area. 1 without it. */
  overscan?: number | undefined;
  /** The smallest distance between two ticks, in px. 8 without it. */
  minTickPx?: number | undefined;
  /** The smallest distance between two major ticks, which have a label, in px. 64 without it. */
  minLabelPx?: number | undefined;
  /** In px per time unit. Without it the zoom has no lower limit. */
  minZoom?: number | undefined;
  /** In px per time unit. Without it the zoom has no upper limit. */
  maxZoom?: number | undefined;
  /** Whether a drag snaps to the times of the snap sources of the Timeline. True without it. */
  snap?: boolean | undefined;
  /** How close on screen an edge that moves has to come to a time to snap to it, in px. 8 without it. */
  snapPx?: number | undefined;
  /** The step of a key, in time units. Without it, the fixed step of the TimeModel, or else the next line of the grid. */
  step?: number | undefined;
  /** The large step of a key, as `step`, with the major lines of the grid. */
  largeStep?: number | undefined;
}

export interface TimeRange {
  start: number;
  end: number;
}

/** What positions are measured from. It changes when the zoom changes, and when a pan took the Viewport far from the origin. */
export interface Layout {
  /** The time at 0 px. */
  origin: number;
  zoom: number;
}

export interface ItemGeometry {
  /** Px from the origin of the layout. */
  x: number;
  /** 0 for a Point. */
  width: number;
}

/** One window onto a Timeline. */
export interface View {
  readonly timeline: TimelineInstance;
  readonly state: {
    readonly viewport: Readable<Viewport>;
    /**
     * Positions are measured from the origin of the layout and not from the Viewport, so a pan changes none of them:
     * it only changes the offset.
     */
    readonly layout: Readable<Layout>;
    /** The px from the left edge of the Viewport to the origin of the layout. What holds positioned content is moved by it. */
    readonly offset: Readable<number>;
    /** The width of the content area in px. 0 until it is measured. */
    readonly width: Readable<number>;
    /**
     * The times that Items and ticks are rendered for: the visible times and, on each side, the overscan.
     * It changes only when the visible times leave it, or when a zoom in made it more than twice as long as needed,
     * so a pan or a zoom inside it changes no list.
     * `null` until the width is measured.
     */
    readonly window: Readable<TimeRange | null>;
    /** The ticks of the window, in time order. Empty until the width is measured. */
    readonly ticks: Readable<readonly Tick[]>;
    /**
     * Where the drag in progress snapped, and the key of the source that it snapped to, so a guide can look different
     * for each source. `null` while it does not snap.
     */
    readonly snap: Readable<Snap | null>;
  };
  /** The px of a time from the left edge of the Viewport: where it is on screen. A whole px, the same one an Item at that time is drawn at. */
  timeToPx(time: number): number;
  /** The time at a px from the left edge of the Viewport, with fractions. */
  pxToTime(px: number): number;
  /** The px of a time from the origin of the layout, for an element inside a content element. A pan does not change it. */
  timeToLayoutPx(time: number): number;
  /**
   * The place of an Item inside a content element, in px from the origin of the layout. Use `timeToPx` for a place on screen.
   * For an Item of the Gesture in progress it is the place of its Preview.
   */
  geometry(item: AnyItem): ItemGeometry;
  /**
   * The time one key step from `time`: the next line of the grid in that direction, or `time` plus or minus a fixed
   * step of the options or the TimeModel. A large step goes to the next major line, or by the large fixed step.
   */
  stepFrom(time: number, direction: 'earlier' | 'later', large?: boolean): number;
  /** Multiplies the zoom by `factor`. The time at `anchor`, in px from the left edge, stays where it is. */
  zoomBy(factor: number, anchor?: number): void;
  /** Moves the Viewport by `px`. A positive value moves it to later times. */
  panBy(px: number): void;
  /**
   * The ids of the Items of a Track that lie in the window, in time order. `undefined` asks for the Items without a Track.
   * An Item of the Gesture in progress is always listed, for the Track of its Preview.
   */
  visibleItems(trackId: string | undefined): Readable<readonly string[]>;
  setWidth(px: number): void;
  /**
   * Called by what watches the lanes. The lane of a Track that is not on screen has no visible Items.
   * A Track that nothing was reported about counts as on screen.
   */
  setTrackOnScreen(trackId: string | undefined, onScreen: boolean): void;
  /** Sets the given options and keeps the others. An option set to `undefined` is no longer given. */
  setOptions(options: ViewOptions): void;
  /** The entry for neutral input events. Returns whether the input did something, which is false for a key without a Binding. */
  input(event: ViewInput): boolean;
}

/** 100 px of a wheel, one notch of most mice, doubles or halves the zoom. */
const ZOOM_PER_WHEEL_PX = 0.01;

/** Browsers lose precision with very large px values, so the origin moves before an offset grows past this. */
const MAX_OFFSET_PX = 50_000;

const MAX_VIEW_TICKS = 5000;

/** A window stays in use until it is this many times as long as a new one would be. */
const MAX_WINDOW_LENGTH = 2;

function checkOptions(options: ViewOptions): void {
  if (options.defaultViewport?.start !== undefined) {
    checkFinite('The start of defaultViewport', options.defaultViewport.start);
  }
  if (options.defaultViewport?.zoom !== undefined) {
    checkPositive('The zoom of defaultViewport', options.defaultViewport.zoom);
  }
  if (options.maxZoom !== undefined) {
    checkAboveZero('maxZoom', options.maxZoom);
  }
  for (const name of ['minZoom', 'minTickPx', 'minLabelPx'] as const) {
    const value = options[name];
    if (value !== undefined) {
      checkPositive(name, value);
    }
  }
  if (options.minZoom !== undefined && options.maxZoom !== undefined) {
    checkAtMost('minZoom', options.minZoom, 'maxZoom', options.maxZoom);
  }
  if (options.overscan !== undefined) {
    checkNotNegative('overscan', options.overscan);
  }
  if (options.snapPx !== undefined) {
    checkNotNegative('snapPx', options.snapPx);
  }
  for (const name of ['step', 'largeStep'] as const) {
    const value = options[name];
    if (value !== undefined) {
      checkPositive(name, value);
    }
  }
  if (options.viewport) {
    checkFinite('The start of the viewport', options.viewport.start);
    checkPositive('The zoom of the viewport', options.viewport.zoom);
  }
}

export function createView(timeline: TimelineInstance, initialOptions: ViewOptions = {}): View {
  checkOptions(initialOptions);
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

  // Kept between runs of the computed below, which returns it again while it still fits.
  let lastLayout: Layout = { origin: viewport.get().start, zoom: viewport.get().zoom };

  const layout = computed((): Layout => {
    const { start, zoom } = viewport.get();
    if (lastLayout.zoom !== zoom || Math.abs((start - lastLayout.origin) * zoom) > MAX_OFFSET_PX) {
      lastLayout = { origin: start, zoom };
    }
    return lastLayout;
  });

  const offset = computed(() => {
    const { origin, zoom } = layout.get();
    // Adding 0 turns -0 into 0.
    return Math.round((origin - viewport.get().start) * zoom) + 0;
  });

  function timeToLayoutPx(time: number): number {
    checkFinite('The time to convert to px', time);
    const { origin, zoom } = layout.get();
    return Math.round((time - origin) * zoom);
  }

  function pxToTime(px: number): number {
    checkFinite('The px to convert to a time', px);
    const { start, zoom } = viewport.get();
    return start + px / zoom;
  }

  /** Pans so that the start of an Item is in the visible times, a quarter of the width from the left edge. */
  function reveal(id: string): void {
    const item = timeline.getItem(id);
    const visibleWidth = width.get();
    if (item && visibleWidth > 0) {
      const x = timeToLayoutPx(item.start) + offset.get();
      if (x < 0 || x >= visibleWidth) {
        panBy(x - visibleWidth / 4);
      }
    }
  }

  function zoomBy(factor: number, anchor = 0): void {
    checkPositive('The factor of a zoom', factor);
    checkFinite('The anchor of a zoom', anchor);
    const { start, zoom } = reported.get() ?? viewport.get();
    const next = limited(zoom * factor);
    checkPositive('The zoom after a zoom', next);
    if (next !== zoom) {
      change({ start: start + anchor / zoom - anchor / next, zoom: next });
    }
  }

  function panBy(px: number): void {
    checkFinite('The px of a pan', px);
    const { start, zoom } = reported.get() ?? viewport.get();
    if (px !== 0) {
      change({ start: start + px / zoom, zoom });
    }
  }

  // State, so that the ticks follow a change of these options.
  const tickDistances = atom({ minTickPx: options.minTickPx ?? 8, minLabelPx: options.minLabelPx ?? 64 });

  // Kept between runs of the computed below, which returns it again while the visible times are inside it.
  let last: { range: TimeRange; length: number } | null = null;

  const renderWindow = computed((): TimeRange | null => {
    const { start, zoom } = viewport.get();
    const span = width.get() / zoom;
    if (span === 0) {
      last = null;
      return null;
    }
    const length = span * (1 + 2 * (options.overscan ?? 1));
    const fits =
      last &&
      start >= last.range.start &&
      start + span <= last.range.end &&
      // After a zoom in, the window holds far more than is needed, and every Item in it is written on each step.
      last.length <= length * MAX_WINDOW_LENGTH;
    if (!(last && fits)) {
      const slack = (length - span) / 2;
      last = { range: { start: start - slack, end: start + span + slack }, length };
    }
    return last.range;
  });

  // Its own value, so the ticks are not computed again on a pan.
  const currentZoom = computed(() => viewport.get().zoom);

  const ticks = computed((): readonly Tick[] => {
    const range = renderWindow.get();
    if (!range) {
      return [];
    }
    const zoom = currentZoom.get();
    const { minTickPx, minLabelPx } = tickDistances.get();
    // A very wide window gets ticks that are further apart, and not more of them than a page can hold.
    const spread = ((range.end - range.start) * zoom) / MAX_VIEW_TICKS;
    return timeline.timeModel.ticks({ ...range, zoom, minTickPx: Math.max(minTickPx, spread), minLabelPx });
  });

  const offScreen = atom<ReadonlySet<string | undefined>>(new Set());

  // The drag in progress. A drag on the Ruler moves the Clock. A drag on an Item or its edge is a Gesture: `time` and
  // `trackIndex` are where it started. The start is kept as a time, so a pan or a zoom during the drag does not move the grab.
  let drag:
    | { kind: 'seek' }
    | { kind: 'move'; time: number; trackIndex: number | null; trackDelta: number }
    | { kind: 'resize'; time: number; edge: 'start' | 'end' }
    | null = null;
  // The last place of the pointer of the drag. A pan or a zoom moves the time under a pointer that stands still.
  let pointer: { x: number; trackIndex: number | null; mod: boolean } | null = null;

  /** Runs a Command if a Plugin of the Timeline has it, so a Plugin that is left out turns its input off. */
  function runCommand(call: CommandCall): boolean {
    return call.command in timeline.commands && timeline.run(call, view);
  }

  function startDrag({ target, x, trackIndex }: Extract<ViewInput, { type: 'dragStart' }>): boolean {
    drag = null;
    pointer = { x, trackIndex, mod: false };
    if (target.kind === 'ruler') {
      if (runCommand({ command: 'seek', args: { time: pxToTime(x) } })) {
        drag = { kind: 'seek' };
      }
    } else if (target.kind === 'item' || target.kind === 'itemEdge') {
      startGesture(target, x, trackIndex);
    }
    return drag !== null;
  }

  /** A drag on an Item moves the selected Items, one on an edge resizes them. An edge of a Point has nothing to resize. */
  function startGesture(
    target: Extract<Target, { kind: 'item' | 'itemEdge' }>,
    x: number,
    trackIndex: number | null,
  ): void {
    const item = timeline.getItem(target.id);
    if (!item || (target.kind === 'itemEdge' && item.duration === undefined)) {
      // A drag that does not start must not leave a Gesture from before it, which nothing would end.
      timeline.setGesture(null);
      return;
    }
    // A drag moves or resizes as the Commands of the same name do: without them, as without the editing Plugin, none.
    if (!((target.kind === 'item' ? 'move' : 'resize') in timeline.commands)) {
      return;
    }
    const { id } = target;
    const time = pxToTime(x);
    batch(() => {
      runCommand({ command: 'focus', args: { id } });
      if (!timeline.state.selection.get().ids.includes(id)) {
        runCommand({ command: 'select', args: { ids: [id] } });
      }
      // A rejected start keeps the last Gesture, which must not be one from before this drag.
      timeline.setGesture(null);
      timeline.setGesture(
        target.kind === 'item'
          ? { kind: 'move', delta: 0, trackDelta: 0 }
          : { kind: 'resize', edge: target.edge, delta: 0 },
      );
    });
    // Without a Gesture, because a Constraint rejected it, the press stays a click.
    if (timeline.state.gesture.get()) {
      drag =
        target.kind === 'item'
          ? { kind: 'move', time, trackIndex, trackDelta: 0 }
          : { kind: 'resize', time, edge: target.edge };
    }
  }

  const lastSnap = atom<Snap | null>(null);
  // Only while there is a Gesture: the cancel Command ends it without an input of the View.
  const snap = computed(() => (timeline.state.gesture.get() ? lastSnap.get() : null));

  /** Changes the Gesture, snapped when the View snaps. The snap time counts only when the Constraints left it in reach. */
  function changeGesture(next: GestureChange, mod: boolean): void {
    const current = timeline.state.gesture.get();
    const all = timeline.state.items.get();
    const items = current ? current.ids.flatMap(id => all.get(id) ?? []) : [];
    const reach = (options.snapPx ?? 8) / currentZoom.get();
    const result =
      // The Mod key turns snapping around while it is held, as in tldraw.
      (options.snap !== false) === mod
        ? { change: next, snap: null }
        : snapped(timeline.state.config.get().snapSources, next, reach, { timeline, view, items });
    batch(() => {
      timeline.setGesture(result.change);
      const reached = timeline.state.gesture.get()?.delta === result.change.delta;
      lastSnap.set(reached ? result.snap : null);
    });
  }

  /** A Gesture of the drag commits, or ends without a change when the drag was cancelled. */
  function endDrag(cancelled: boolean): void {
    const ended = drag;
    drag = null;
    pointer = null;
    lastSnap.set(null);
    if (ended && ended.kind !== 'seek') {
      if (cancelled) {
        timeline.setGesture(null);
      } else {
        timeline.commitGesture({ source: 'user', command: ended.kind });
      }
    }
  }

  function dragInput(event: Extract<ViewInput, { type: 'dragStart' | 'dragMove' | 'dragEnd' }>): boolean {
    if (event.type === 'dragStart') {
      lastSnap.set(null);
      return startDrag(event);
    }
    // The Gesture can be over before the pointer is released: the cancel Command ends it.
    if (!drag || (drag.kind !== 'seek' && !timeline.state.gesture.get())) {
      drag = null;
      lastSnap.set(null);
      return false;
    }
    if (event.type === 'dragEnd') {
      endDrag(event.cancelled);
      return true;
    }
    pointer = { x: event.x, trackIndex: event.trackIndex, mod: event.mod === true };
    if (drag.kind === 'seek') {
      runCommand({ command: 'seek', args: { time: pxToTime(event.x) } });
    } else if (drag.kind === 'resize') {
      changeGesture(
        { kind: 'resize', edge: drag.edge, delta: Math.round(pxToTime(event.x) - drag.time) },
        event.mod === true,
      );
    } else {
      if (event.trackIndex !== null && drag.trackIndex !== null) {
        drag.trackDelta = event.trackIndex - drag.trackIndex;
      }
      const delta = Math.round(pxToTime(event.x) - drag.time);
      changeGesture({ kind: 'move', delta, trackDelta: drag.trackDelta }, event.mod === true);
    }
    return true;
  }

  viewport.subscribe(() => {
    if (drag && pointer) {
      dragInput({ type: 'dragMove', ...pointer });
    }
  });

  const visibleItems = new Map<string | undefined, Readable<readonly string[]>>();

  /**
   * The distance of two lines of the grid, or of two major lines. With fewer than two major lines, as in a very narrow
   * View, the large step is the small one, and one time unit while there are not two ticks at all.
   */
  function gridStep(major: boolean): number {
    const times = ticks
      .get()
      .filter(tick => !major || tick.level === 'major')
      .map(tick => tick.time);
    const [first, second] = times;
    if (first !== undefined && second !== undefined) {
      return second - first;
    }
    return major ? gridStep(false) : 1;
  }

  function keyInput(event: KeyPress): boolean {
    // A Binding of a Command that no Plugin has leaves its key to the page.
    const bindings = timeline.state.config.get().bindings.filter(({ command }) => command in timeline.commands);
    const binding = findBinding(bindings, event, timeline.state.grab.get() ? 'grab' : undefined);
    if (!binding) {
      return false;
    }
    // The key is taken, so the browser does not act on it either.
    if (event.repeat && !binding.repeat) {
      return true;
    }
    const focusBefore = timeline.state.focus.get();
    const handled = timeline.run(binding, view);
    const focus = timeline.state.focus.get();
    if (focus && focus !== focusBefore) {
      reveal(focus.id);
    }
    return handled;
  }

  const view: View = {
    timeline,
    state: { viewport, layout, offset, width, window: renderWindow, ticks, snap },
    visibleItems(trackId) {
      let ids = visibleItems.get(trackId);
      if (!ids) {
        // A list with the same ids stays the same array, so what renders it does not render again.
        ids = computed(
          () => {
            const range = renderWindow.get();
            // Read for the dependency: the index holds the same Items, but is not state.
            const all = timeline.state.items.get();
            const found =
              range && !offScreen.get().has(trackId) ? timeline.queryRange(trackId, range.start, range.end) : [];
            // The Item with the Focus is always there, so that it has an element that the browser can focus.
            const focused = all.get(timeline.state.focus.get()?.id ?? '');
            let listed = found;
            if (focused && focused.trackId === trackId && !found.includes(focused)) {
              listed = [...found, focused];
            }
            // The Items of a Gesture are in the lane of their Preview, also when that is outside the window, and the
            // ones that its commit would remove are not, except the one with the Focus, which must keep its element.
            const previews = timeline.state.previews.get();
            const removed = timeline.state.previewRemoved.get();
            if (previews.size > 0 || removed.size > 0) {
              // The Previews themselves, so the order is the order on screen during the Gesture.
              const here = [...previews.values()].filter(preview => preview.trackId === trackId);
              listed = [
                ...listed.filter(item => !previews.has(item.id) && !(removed.has(item.id) && item !== focused)),
                ...here,
              ];
            }
            if (listed !== found) {
              // The order of the range index: by start, and by id for the same start.
              listed.sort((a, b) => a.start - b.start || Number(a.id > b.id) - Number(a.id < b.id));
            }
            return listed.map(item => item.id);
          },
          (current, next) => current.length === next.length && current.every((id, index) => id === next[index]),
        );
        visibleItems.set(trackId, ids);
      }
      return ids;
    },
    timeToPx: time => timeToLayoutPx(time) + offset.get(),
    pxToTime,
    timeToLayoutPx,
    // Each edge is rounded on its own and the width is the difference, so Items that touch in time share an edge.
    geometry(item) {
      const { start, duration } = timeline.state.previews.get().get(item.id) ?? item;
      const x = timeToLayoutPx(start);
      return { x, width: duration === undefined ? 0 : timeToLayoutPx(start + duration) - x };
    },
    stepFrom(time, direction, large = false) {
      const sign = direction === 'later' ? 1 : -1;
      const steps = timeline.timeModel.steps;
      const fixed = large ? (options.largeStep ?? steps?.large) : (options.step ?? steps?.small);
      if (fixed !== undefined) {
        return time + sign * fixed;
      }
      const line = gridStep(large);
      return sign > 0 ? Math.floor(time / line) * line + line : Math.ceil(time / line) * line - line;
    },
    zoomBy,
    panBy,
    setWidth(px) {
      checkNotNegative('The width of a View', px);
      if (px !== width.get()) {
        width.set(px);
      }
    },
    setTrackOnScreen(trackId, onScreen) {
      const current = offScreen.get();
      const wasOnScreen = !current.has(trackId);
      if (wasOnScreen !== onScreen) {
        const next = new Set(current);
        if (onScreen) {
          next.delete(trackId);
        } else {
          next.add(trackId);
        }
        offScreen.set(next);
      }
    },
    setOptions(next) {
      const merged = { ...options, ...next };
      checkOptions(merged);
      options = merged;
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
      if (event.type === 'key') {
        return keyInput(event);
      }
      if (event.type === 'dragStart' || event.type === 'dragMove' || event.type === 'dragEnd') {
        return dragInput(event);
      }
      if (event.type === 'pan') {
        panBy(event.px);
      } else if (event.type === 'zoom') {
        zoomBy(2 ** (-event.delta * ZOOM_PER_WHEEL_PX), event.x);
      } else if (event.target.kind === 'ruler') {
        runCommand({ command: 'seek', args: { time: pxToTime(event.x) } });
      } else if (event.target.kind === 'item' || event.target.kind === 'itemEdge') {
        const { id } = event.target;
        // The Item can be gone by now, for example when its element is still on the page for a moment.
        if (timeline.getItem(id)) {
          batch(() => {
            runCommand({ command: 'focus', args: { id } });
            if (event.shift) {
              runCommand({ command: 'selectRange', args: { to: id } });
            } else if (event.mod) {
              runCommand({ command: 'toggleSelection' });
            } else {
              runCommand({ command: 'select', args: { ids: [id] } });
            }
          });
        }
      } else if (!(event.shift || event.mod)) {
        runCommand({ command: 'clearSelection' });
      }
      return true;
    },
  };
  return view;
}
