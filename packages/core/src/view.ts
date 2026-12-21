import { findBinding, type KeyPress } from './bindings';
import { checkAboveZero, checkAtMost, checkFinite, checkNotNegative, checkPositive } from './check';
import type { AnyCommands } from './commands';
import { createReported } from './controlled';
import { TimelinedError } from './errors';
import type { ViewInput } from './input';
import type { DragSession, PointerClick, PointerContext, PointerHandler, PointerModifiers } from './pointer';
import { atom, computed, type Readable } from './reactive';
import { byTime, type Item } from './records';
import type { Tick } from './time-model';
import type { TimelineInstance } from './timeline';

/** The visible part of a Timeline in a View: where it starts and how far it is zoomed. */
export interface Viewport {
  /** The time at the left edge. */
  start: number;
  /** Px per time unit. */
  zoom: number;
}

/**
 * The options of `createView` and `setOptions`.
 *
 * The Viewport is controlled when `viewport` is given: a pan or zoom then changes nothing itself.
 * It is reported to `onViewportChange`, and the owner passes the next Viewport back with `setOptions`.
 * Without it, a pan or zoom changes the Viewport and `onViewportChange` is still called.
 * Changes that follow each other without a pause, such as a pan and a zoom in one frame, build on the Viewport that was
 * last reported. A change after the owner passed a Viewport, changed or not, or after a pause, builds on the Viewport of the owner.
 *
 * `undefined` means the same as a missing option.
 */
export interface ViewOptions {
  /** The Viewport, controlled. */
  viewport?: Viewport | undefined;
  /** Called with the next Viewport after a pan or a zoom, controlled or not. */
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
  /**
   * The times that a pan and a zoom keep the Viewport in: its left edge stays at `start` or later, and its right edge at
   * `end` or before, unless the View shows more than the bounds, when its left edge is at `start`. `start` is 0 without
   * it, so the View does not go before time 0, and -Infinity lets it. There is no `end` without it. A controlled
   * `viewport` is shown as the owner gives it.
   */
  panBounds?: { start?: number | undefined; end?: number | undefined } | undefined;
  /** The step of a key, in time units. Without it, the fixed step of the TimeModel, or else the next line of the grid. */
  step?: number | undefined;
  /** The large step of a key, as `step`, with the major lines of the grid. */
  largeStep?: number | undefined;
}

/** A range of times, both ends included. */
export interface TimeRange {
  start: number;
  end: number;
}

/** What positions are measured from. It changes when the zoom changes, and when a pan took the Viewport far from the origin. */
export interface Layout {
  /** The time at 0 px. */
  origin: number;
  /** Px per time unit, the zoom of the Viewport. */
  zoom: number;
}

/** Where an Item is drawn, in px. */
export interface ItemGeometry {
  /** Px from the origin of the layout. */
  x: number;
  /** 0 for a Point. */
  width: number;
}

/** One window onto a Timeline. */
export interface View {
  /** The Timeline that the View shows. */
  readonly timeline: TimelineInstance;
  /** The state of the View. */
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
     * The times that a scrollbar covers, such as the Navigator: from the first start to the last end of the Items,
     * and further where the visible times reach further. `null` until the width is measured.
     */
    readonly extent: Readable<TimeRange | null>;
  };
  /** The px of a time from the left edge of the Viewport: where it is on screen. A whole px, the same one an Item at that time is drawn at. */
  timeToPx(time: number): number;
  /** The time at a px from the left edge of the Viewport, with fractions. */
  pxToTime(px: number): number;
  /** The px of a time from the origin of the layout, for an element inside a content element. A pan does not change it. */
  timeToLayoutPx(time: number): number;
  /**
   * The place of an Item inside a content element, in px from the origin of the layout. Use `timeToPx` for a place on
   * screen. For an Item in `state.preview` of the Timeline it is the place that the Preview shows.
   */
  geometry(item: Item): ItemGeometry;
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
   * Zooms and pans so that the View shows the times from `start` to `end`, as far as the zoom limits and the pan bounds
   * allow. Nothing happens before the width is measured. Throws for an `end` that is not after `start`.
   */
  setVisibleRange(start: number, end: number): void;
  /**
   * Zooms and pans so that the View shows every Item, from the first start to the last end, with room of `padding` px
   * on each side, 0 without it. Nothing happens without Items, or before the width is measured.
   */
  zoomToFit(options?: { padding?: number | undefined }): void;
  /**
   * The ids of the Items of a Track that lie in the window, in time order. `undefined` asks for the Items without a Track.
   * The Item with the Focus is always listed, so it has an element to focus. An Item in `state.preview` of the Timeline
   * is listed for the Track that the Preview shows it on, also outside the window, and one that the Preview would
   * remove is not listed unless it has the Focus.
   */
  visibleItems(trackId: string | undefined): Readable<readonly string[]>;
  /**
   * Adapter API, which `@timelined/dom` calls: an app does not. Sets the width of the content area in px, as measured
   * by what renders the View.
   */
  setWidth(px: number): void;
  /**
   * Adapter API, which `@timelined/dom` calls: an app does not. Says whether the lane of a Track is on screen. The lane
   * of a Track that is not on screen has no visible Items. A Track that nothing was reported about counts as on screen.
   */
  setTrackOnScreen(trackId: string | undefined, onScreen: boolean): void;
  /** Sets the given options and keeps the others. An option set to `undefined` goes back to its default. */
  setOptions(options: ViewOptions): void;
  /**
   * Adapter API, which `@timelined/dom` calls, and tests: the entry for neutral input events. Returns whether the input
   * did something, which is false for a key without a Binding.
   */
  input(event: ViewInput): boolean;
}

/** The zoom to start with when the options give none, in px per time unit. */
const DEFAULT_ZOOM = 0.1;

/** The modifier keys of an input event: a key it does not name is not held. */
const modifiersOf = ({ shift, alt, mod }: Partial<PointerModifiers>): PointerModifiers => ({
  shift: shift === true,
  alt: alt === true,
  mod: mod === true,
});

/** `minTickPx` when the options give none. */
const DEFAULT_MIN_TICK_PX = 8;

/** `minLabelPx` when the options give none. */
const DEFAULT_MIN_LABEL_PX = 64;

/** 100 px of a wheel, one notch of most mice, doubles or halves the zoom. */
const ZOOM_PER_WHEEL_PX = 0.01;

/** Browsers lose precision with very large px values, so the origin moves before an offset grows past this. */
const MAX_OFFSET_PX = 50_000;

/** The most ticks that a window gets: a wider one gets ticks that are further apart. */
const MAX_VIEW_TICKS = 5000;

/** A window stays in use until it is this many times as long as a new one would be. */
const MAX_WINDOW_LENGTH = 2;

/** Whether two lists have the same ticks, in the same order. */
function sameTicks(a: readonly Tick[], b: readonly Tick[]): boolean {
  return (
    a.length === b.length &&
    a.every((tick, index) => {
      const other = b[index];
      return (
        other !== undefined && tick.time === other.time && tick.level === other.level && tick.label === other.label
      );
    })
  );
}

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
  if (options.panBounds) {
    const { start = 0, end = Number.POSITIVE_INFINITY } = options.panBounds;
    // -Infinity at the start and Infinity at the end are no bound on that side. The other infinities and NaN leave no
    // time to show.
    if (
      Number.isNaN(start) ||
      Number.isNaN(end) ||
      start === Number.POSITIVE_INFINITY ||
      end === Number.NEGATIVE_INFINITY
    ) {
      throw new TimelinedError('invalid-argument', `panBounds from ${start} to ${end} leave no time to show.`);
    }
    checkAtMost('The start of panBounds', start, 'its end', end);
  }
  if (options.overscan !== undefined) {
    checkNotNegative('overscan', options.overscan);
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

/** A View of a Timeline. It reads the options once to start, and `setOptions` changes them later. */
export function createView(timeline: TimelineInstance, initialOptions: ViewOptions = {}): View {
  checkOptions(initialOptions);
  let options = initialOptions;

  /** The zoom held between `minZoom` and `maxZoom`. */
  function limited(zoom: number): number {
    return Math.min(Math.max(zoom, options.minZoom ?? 0), options.maxZoom ?? Number.POSITIVE_INFINITY);
  }

  const width = atom(0);

  /** The start of the Viewport held in `panBounds`, for a zoom. The start bound wins over the end. */
  function bounded(start: number, zoom: number): number {
    const { start: low = 0, end: high = Number.POSITIVE_INFINITY } = options.panBounds ?? {};
    return Math.max(Math.min(start, high - width.get() / zoom), low);
  }

  /** Moves an uncontrolled Viewport into the pan bounds. A controlled one is as its owner gives it. */
  function applyBounds(): void {
    if (options.viewport !== undefined) {
      return;
    }
    const { start, zoom } = viewport.get();
    const next = bounded(start, zoom);
    if (next !== start) {
      change({ start: next, zoom });
    }
  }

  const startZoom = limited(options.defaultViewport?.zoom ?? DEFAULT_ZOOM);
  const viewport = atom<Viewport>(
    options.viewport ?? { start: bounded(options.defaultViewport?.start ?? 0, startZoom), zoom: startZoom },
  );

  // What the owner of a controlled Viewport was last told. Kept until it passes a Viewport again, and at most
  // until the code that made the change is done: an owner that has not answered by then has rejected it.
  const reported = createReported<Viewport>();

  /** Changes the Viewport, or only reports the change when it is controlled. */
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
      change({ start: bounded(start + anchor / zoom - anchor / next, next), zoom: next });
    }
  }

  /** The zoom at the start of the pinch that is on, and the time that was between its fingers then. */
  let pinch: { zoom: number; time: number } | null = null;

  /**
   * The zoom and the place are counted from the start of the pinch and not from the move before. A chain of zooms
   * would lose what a zoom limit cut off: the fingers would have to come back to where they met the limit before the
   * zoom moves again.
   */
  function pinchInput(event: Extract<ViewInput, { type: 'pinchStart' | 'pinchMove' | 'pinchEnd' }>): boolean {
    if (event.type === 'pinchStart') {
      checkFinite('The x of a pinch', event.x);
      const { start, zoom } = reported.get() ?? viewport.get();
      pinch = { zoom, time: start + event.x / zoom };
      return true;
    }
    if (!pinch) {
      return false;
    }
    if (event.type === 'pinchEnd') {
      pinch = null;
      return true;
    }
    checkPositive('The scale of a pinch', event.scale);
    checkFinite('The x of a pinch', event.x);
    const current = reported.get() ?? viewport.get();
    const zoom = limited(pinch.zoom * event.scale);
    // A scale above 0 can still take the zoom to 0 or past the largest number.
    checkPositive('The zoom after a pinch', zoom);
    const start = bounded(pinch.time - event.x / zoom, zoom);
    if (zoom !== current.zoom || start !== current.start) {
      change({ start, zoom });
    }
    return true;
  }

  function panBy(px: number): void {
    checkFinite('The px of a pan', px);
    const { start, zoom } = reported.get() ?? viewport.get();
    const next = bounded(start + px / zoom, zoom);
    if (next !== start) {
      change({ start: next, zoom });
    }
  }

  function setVisibleRange(start: number, end: number): void {
    checkFinite('The start of a visible range', start);
    checkFinite('The end of a visible range', end);
    if (!(end > start)) {
      throw new TimelinedError('invalid-argument', `The end of a visible range must be after its start (${start}).`);
    }
    const visibleWidth = width.get();
    if (visibleWidth === 0) {
      return;
    }
    const zoom = limited(visibleWidth / (end - start));
    checkPositive('The zoom of a visible range', zoom);
    const next = { start: bounded(start, zoom), zoom };
    const current = reported.get() ?? viewport.get();
    if (next.start !== current.start || next.zoom !== current.zoom) {
      change(next);
    }
  }

  // From the first start to the last end of the Items, or `null` without Items. Once for each change of the Items.
  const itemsRange = computed((): TimeRange | null => {
    let first = Number.POSITIVE_INFINITY;
    let last = Number.NEGATIVE_INFINITY;
    for (const item of timeline.state.items.get().values()) {
      first = Math.min(first, item.start);
      last = Math.max(last, item.start + (item.duration ?? 0));
    }
    return first > last ? null : { start: first, end: last };
  });

  function zoomToFit({ padding = 0 }: { padding?: number | undefined } = {}): void {
    checkNotNegative('The padding of zoomToFit', padding);
    const range = itemsRange.get();
    const visibleWidth = width.get();
    if (!range || visibleWidth === 0) {
      return;
    }
    // Items that are all at one time keep the zoom, and are shown after the padding.
    const { zoom: currentZoom } = reported.get() ?? viewport.get();
    const length = range.end - range.start;
    const usable = visibleWidth - 2 * padding;
    const zoom = length > 0 && usable > 0 ? limited(usable / length) : currentZoom;
    setVisibleRange(range.start - padding / zoom, range.start - padding / zoom + visibleWidth / zoom);
  }

  const extent = computed((): TimeRange | null => {
    const visibleWidth = width.get();
    if (visibleWidth === 0) {
      return null;
    }
    const { start, zoom } = viewport.get();
    const range = itemsRange.get();
    const end = start + visibleWidth / zoom;
    return { start: Math.min(range?.start ?? start, start), end: Math.max(range?.end ?? end, end) };
  });

  // State, so that the ticks follow a change of these options.
  const tickDistances = atom({
    minTickPx: options.minTickPx ?? DEFAULT_MIN_TICK_PX,
    minLabelPx: options.minLabelPx ?? DEFAULT_MIN_LABEL_PX,
  });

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

  // The ticks of the last run, which the computed below returns again while it gets the same ones.
  let lastTicks: readonly Tick[] = [];

  // A zoom inside the window mostly keeps the times of the ticks. The list stays the same then, so a Ruler that renders
  // them does not render again: the writer moves the tick elements to the new zoom.
  const ticks = computed((): readonly Tick[] => {
    const range = renderWindow.get();
    if (!range) {
      lastTicks = [];
      return lastTicks;
    }
    const zoom = currentZoom.get();
    const { minTickPx, minLabelPx } = tickDistances.get();
    // A very wide window gets ticks that are further apart, and not more of them than a page can hold.
    const spread = ((range.end - range.start) * zoom) / MAX_VIEW_TICKS;
    const next = timeline.timeModel.ticks({ ...range, zoom, minTickPx: Math.max(minTickPx, spread), minLabelPx });
    if (!sameTicks(next, lastTicks)) {
      lastTicks = next;
    }
    return lastTicks;
  });

  const offScreen = atom<ReadonlySet<string | undefined>>(new Set());

  // The session of the drag in progress, from the handler that took it.
  let drag: DragSession | null = null;
  // The last place of the pointer of the drag. A pan or a zoom moves the time under a pointer that stands still.
  let pointer: ({ x: number; trackIndex: number | null } & PointerModifiers) | null = null;

  // One object for every handler, made on first use because it holds the View, which is created below.
  let pointerContext: PointerContext | null = null;
  function contextOfPointer(): PointerContext {
    pointerContext ??= { timeline, view };
    return pointerContext;
  }

  /** The handlers of the Plugins, the last first, until one takes the press. */
  function firstTaker<TResult>(take: (handler: PointerHandler) => TResult | null | false | undefined): TResult | null {
    const handlers = timeline.state.config.get().pointerHandlers;
    for (let index = handlers.length - 1; index >= 0; index--) {
      const handler = handlers[index];
      const taken = handler ? take(handler) : null;
      if (taken) {
        return taken;
      }
    }
    return null;
  }

  /** Gives a press to the `press` of every handler, in the order of the Plugins. */
  function seePress(event: PointerClick): void {
    for (const handler of timeline.state.config.get().pointerHandlers) {
      handler.press?.(event, contextOfPointer());
    }
  }

  function moveDrag(): boolean {
    if (!(drag && pointer)) {
      return false;
    }
    if (drag.move({ ...pointer, time: pxToTime(pointer.x) }) === false) {
      drag = null;
      pointer = null;
      return false;
    }
    return true;
  }

  function dragInput(event: Extract<ViewInput, { type: 'dragStart' | 'dragMove' | 'dragEnd' }>): boolean {
    if (event.type === 'dragStart') {
      // A drag that never ended, as when the end of a pointer was lost, is cancelled, so its session can clean up.
      const before = drag;
      drag = null;
      before?.cancel();
      const { target, x, trackIndex } = event;
      const keys = modifiersOf(event);
      const time = pxToTime(x);
      seePress({ target, x, time, ...keys });
      const start = { target, x, time, trackIndex, ...keys };
      drag = firstTaker(handler => handler.drag?.(start, contextOfPointer()));
      pointer = drag ? { x, trackIndex, ...keys } : null;
      return drag !== null;
    }
    if (!drag) {
      return false;
    }
    if (event.type === 'dragEnd') {
      const ended = drag;
      drag = null;
      pointer = null;
      if (event.cancelled) {
        ended.cancel();
      } else {
        ended.end();
      }
      return true;
    }
    pointer = { x: event.x, trackIndex: event.trackIndex, ...modifiersOf(event) };
    return moveDrag();
  }

  viewport.subscribe(() => {
    moveDrag();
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
    const binding = findBinding(
      timeline.state.config.get().bindings,
      event,
      { timeline, view },
      ({ command }) => command in timeline.commands,
    );
    if (!binding) {
      return false;
    }
    // The key is taken, so the browser does not act on it either.
    if (event.repeat && !binding.repeat) {
      return true;
    }
    const focusBefore = timeline.state.focus.get();
    const handled = timeline.run<AnyCommands>(binding, view);
    const focus = timeline.state.focus.get();
    if (focus && focus !== focusBefore) {
      reveal(focus.id);
    }
    return handled;
  }

  const view: View = {
    timeline,
    state: { viewport, layout, offset, width, window: renderWindow, ticks, extent },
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
            // The Items of the Preview are in the lane where it shows them, also when that is outside the window, and
            // the ones that its commit would remove are not, except the one with the Focus, which keeps its element.
            const preview = timeline.state.preview.get();
            if (preview) {
              const { items: previews, removed } = preview;
              // The Items as the Preview shows them, so the order is the order on screen.
              const here = [...previews.values()].filter(shown => shown.trackId === trackId);
              listed = [
                ...listed.filter(item => !previews.has(item.id) && !(removed.has(item.id) && item !== focused)),
                ...here,
              ];
            }
            if (listed !== found) {
              // The order of the range index: by start, and by id for the same start.
              listed.sort(byTime);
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
      const { start, duration } = timeline.state.preview.get()?.items.get(item.id) ?? item;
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
    setVisibleRange,
    zoomToFit,
    setWidth(px) {
      checkNotNegative('The width of a View', px);
      if (px !== width.get()) {
        width.set(px);
        // How far the right edge reaches depends on the width.
        applyBounds();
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
      if ('panBounds' in next) {
        applyBounds();
      }
      const minTickPx = options.minTickPx ?? DEFAULT_MIN_TICK_PX;
      const minLabelPx = options.minLabelPx ?? DEFAULT_MIN_LABEL_PX;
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
      if (event.type === 'pinchStart' || event.type === 'pinchMove' || event.type === 'pinchEnd') {
        return pinchInput(event);
      }
      if (event.type === 'pan') {
        panBy(event.px);
      } else if (event.type === 'zoom') {
        zoomBy(2 ** (-event.delta * ZOOM_PER_WHEEL_PX), event.x);
      } else {
        const { target, x } = event;
        const click = { target, x, time: pxToTime(x), ...modifiersOf(event) };
        seePress(click);
        return firstTaker(handler => handler.click?.(click, contextOfPointer())) ?? false;
      }
      return true;
    },
  };
  return view;
}
