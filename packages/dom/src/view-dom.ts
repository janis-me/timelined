import type { Target, View } from '@timelined/core';

export type Cleanup = () => void;

/** The registration functions of one View. The adapter creates the elements, this object reads and writes them. */
export interface ViewDom {
  /** Receives input and starts everything. Until it registers, nothing listens and nothing is written. */
  root(element: HTMLElement): Cleanup;
  /**
   * Holds the Items of one Track, inside a content element. Only input inside a lane reaches the Timeline.
   * One lane per Track: the View is told whether the lane is near the visible part of the page.
   * `undefined` is the lane of a Timeline without Tracks.
   */
  lane(trackId: string | undefined, element: HTMLElement): Cleanup;
  item(id: string, element: HTMLElement): Cleanup;
  /** The time scale. A click on it moves the Clock to the time under the pointer. */
  ruler(element: HTMLElement): Cleanup;
  /**
   * The line at the current time. It is outside every content element, so its place is measured from the left edge
   * of the Viewport, and it is marked with `data-hidden` when its time is not visible.
   */
  playhead(element: HTMLElement): Cleanup;
  /**
   * An element around positioned elements: the Items of a lane, or the ticks of a Ruler.
   * A pan moves it, so the elements inside it are not written.
   */
  content(element: HTMLElement): Cleanup;
  /** An element of the Ruler that marks a time. */
  tick(time: number, element: HTMLElement): Cleanup;
}

function setAttribute(element: HTMLElement, name: string, value: string | null): void {
  if (element.getAttribute(name) === value) {
    return;
  }
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

function setStyle(element: HTMLElement, name: 'transform' | 'width', value: string): void {
  if (element.style[name] !== value) {
    element.style[name] = value;
  }
}

/**
 * Native controls. A click on one inside a lane is left to the control.
 * A custom control (a `div` with a role) is not in the list: its own listener has to stop the event.
 */
const CONTROLS =
  'button, a[href], input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false" i])';

const LINE_PX = 16;

/** A lane counts as on screen up to this share of the height of what scrolls it, above and below the visible part. */
const ON_SCREEN_MARGIN = 0.5;

const MIDDLE_BUTTON = 1;
/** The bit of the middle button in `buttons`. */
const MIDDLE_BUTTON_DOWN = 4;

/** The closest element around `element` that scrolls its content up and down, or null when only the page does. */
function scrollParentOf(element: Element): Element | null {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/auto|scroll|overlay/.test(getComputedStyle(parent).overflowY)) {
      return parent === document.documentElement || parent === document.body ? null : parent;
    }
  }
  return null;
}

export function createViewDom(view: View): ViewDom {
  const { selection } = view.timeline.state;
  const items = new Map<string, { element: HTMLElement }>();
  const itemIds = new WeakMap<Element, string>();
  // The value is the registration, so the cleanup of an earlier registration of the same element does nothing.
  const lanes = new Map<Element, { trackId: string | undefined }>();
  let visibility: IntersectionObserver | null = null;
  // The value is the registration, as for lanes.
  const ticks = new Map<HTMLElement, { time: number }>();
  const contents = new Map<HTMLElement, object>();
  const rulers = new Map<Element, object>();
  const playheads = new Map<HTMLElement, object>();
  let sizes: ResizeObserver | null = null;
  let activeRoot: { element: HTMLElement; stop: Cleanup } | null = null;

  function writeState(element: HTMLElement, id: string): void {
    const selected = selection.get().ids.includes(id);
    setAttribute(element, 'data-selected', selected ? '' : null);
    setAttribute(element, 'aria-selected', String(selected));
  }

  function writeGeometry(element: HTMLElement, id: string): void {
    const item = view.timeline.getItem(id);
    if (item) {
      const { x, width } = view.geometry(item);
      setStyle(element, 'transform', `translateX(${x}px)`);
      if (item.duration !== undefined) {
        setStyle(element, 'width', `${width}px`);
      }
    }
  }

  function writeTick(element: HTMLElement, time: number): void {
    setStyle(element, 'transform', `translateX(${view.timeToLayoutPx(time)}px)`);
  }

  function writeOffset(element: HTMLElement): void {
    setStyle(element, 'transform', `translateX(${view.state.offset.get()}px)`);
  }

  function writeOffsets(): void {
    for (const element of contents.keys()) {
      writeOffset(element);
    }
  }

  function writePlayheads(): void {
    if (playheads.size === 0) {
      return;
    }
    const x = view.timeToPx(view.timeline.now());
    const width = view.state.width.get();
    for (const element of playheads.keys()) {
      setStyle(element, 'transform', `translateX(${x}px)`);
      setAttribute(element, 'data-hidden', x < 0 || x > width ? '' : null);
    }
  }

  function writeTicks(): void {
    for (const [element, { time }] of ticks) {
      writeTick(element, time);
    }
  }

  /** The element that scrolls the root, or null when the page does. Set while a root is registered. */
  let scrollParent: Element | null = null;

  // Before the observer reports, so that a lane far down does not render its Items first.
  function watchLane(element: Element, trackId: string | undefined): void {
    const { top, bottom } = element.getBoundingClientRect();
    const area = scrollParent?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
    const margin = (area.bottom - area.top) * ON_SCREEN_MARGIN;
    view.setTrackOnScreen(trackId, bottom >= area.top - margin && top <= area.bottom + margin);
    visibility?.observe(element);
    sizes?.observe(element);
  }

  function rulerOf(root: HTMLElement, node: EventTarget | null): Element | null {
    for (
      let element = node instanceof Element ? node : null;
      element && element !== root;
      element = element.parentElement
    ) {
      if (rulers.has(element)) {
        return element;
      }
    }
    return null;
  }

  function laneOf(root: HTMLElement, node: EventTarget | null): Element | null {
    for (
      let element = node instanceof Element ? node : null;
      element && element !== root;
      element = element.parentElement
    ) {
      if (lanes.has(element)) {
        return element;
      }
    }
    return null;
  }

  /** What a node inside a registered lane hit, or `null` for a node outside every lane or inside a control. */
  function targetOf(root: HTMLElement, node: EventTarget | null): Target | null {
    const lane = laneOf(root, node);
    if (!lane) {
      return null;
    }
    for (let element = node as Element; element !== lane; element = element.parentElement as Element) {
      const id = itemIds.get(element);
      if (id !== undefined) {
        return { kind: 'item', id };
      }
      // Checked after the Item, because an Item element may be a control itself.
      if (element.matches(CONTROLS)) {
        return null;
      }
    }
    return { kind: 'empty' };
  }

  function start(root: HTMLElement): Cleanup {
    const onClick = (event: MouseEvent): void => {
      const ruler = rulerOf(root, event.target);
      if (ruler) {
        // A click on a control inside the Ruler is left to the control, as in a lane.
        if (!(event.target as Element).closest(CONTROLS)) {
          view.input({ type: 'seek', x: event.clientX - ruler.getBoundingClientRect().left });
        }
        return;
      }
      const target = targetOf(root, event.target);
      if (target) {
        view.input({ type: 'click', target });
      }
    };
    root.addEventListener('click', onClick);

    // Wheel events arrive more often than frames, so they are summed and sent once per frame.
    let pan = 0;
    let zoom = { delta: 0, x: 0 };
    let frame: number | null = null;
    const flush = (): void => {
      const input = { pan, zoom };
      frame = null;
      pan = 0;
      zoom = { delta: 0, x: 0 };
      // The anchor of the zoom is in px, so it is still under the pointer after the pan.
      if (input.pan !== 0) {
        view.input({ type: 'pan', px: input.pan });
      }
      if (input.zoom.delta !== 0) {
        view.input({ type: 'zoom', ...input.zoom });
      }
    };
    const onWheel = (event: WheelEvent): void => {
      const lane = laneOf(root, event.target);
      if (!lane) {
        return;
      }
      const px = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PX : 1;
      if ((event.ctrlKey || event.metaKey) && event.deltaY !== 0) {
        zoom = { delta: zoom.delta + event.deltaY * px, x: event.clientX - lane.getBoundingClientRect().left };
      } else if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        pan += event.deltaX * px;
      } else if (event.shiftKey) {
        // Chrome and Safari on macOS turn a wheel with Shift into a horizontal one themselves. Others keep it vertical.
        pan += event.deltaY * px;
      } else {
        return;
      }
      event.preventDefault();
      frame ??= requestAnimationFrame(flush);
    };
    root.addEventListener('wheel', onWheel, { passive: false });

    // A drag with the middle button pans. `x` is the last position of its pointer.
    let drag: { pointerId: number; x: number } | null = null;
    const onPointerDown = (event: PointerEvent): void => {
      if (drag || event.button !== MIDDLE_BUTTON || !targetOf(root, event.target)) {
        return;
      }
      // Some browsers start to scroll the page with the middle button.
      event.preventDefault();
      drag = { pointerId: event.pointerId, x: event.clientX };
      root.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent): void => {
      if (event.pointerId !== drag?.pointerId) {
        return;
      }
      // The release can be missed, for example when the capture failed and it happened outside the root.
      if ((event.buttons & MIDDLE_BUTTON_DOWN) === 0) {
        drag = null;
        return;
      }
      pan += drag.x - event.clientX;
      drag.x = event.clientX;
      frame ??= requestAnimationFrame(flush);
    };
    const endDrag = (event: PointerEvent): void => {
      if (event.pointerId === drag?.pointerId) {
        drag = null;
      }
    };
    root.addEventListener('pointerdown', onPointerDown);
    root.addEventListener('pointermove', onPointerMove);
    root.addEventListener('pointerup', endDrag);
    root.addEventListener('pointercancel', endDrag);
    root.addEventListener('lostpointercapture', endDrag);

    // Every lane is as wide as the content area, so each of them can report the width.
    // A lane that is hidden or not in the document has no width and is skipped.
    sizes = new ResizeObserver(entries => {
      for (const entry of entries) {
        const width = entry.contentBoxSize[0]?.inlineSize;
        if (width) {
          view.setWidth(width);
        }
      }
    });
    scrollParent = scrollParentOf(root);
    visibility = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          const lane = lanes.get(entry.target);
          if (lane) {
            view.setTrackOnScreen(lane.trackId, entry.isIntersecting);
          }
        }
      },
      // The margin is counted from the root of the observer, so that has to be what scrolls the lanes.
      { root: scrollParent, rootMargin: `${ON_SCREEN_MARGIN * 100}% 0px` },
    );
    for (const [lane, { trackId }] of lanes) {
      watchLane(lane, trackId);
    }

    // While the Clock is playing, the Playhead is written in every frame. The time of the state is too coarse for that.
    let clockFrame: number | null = null;
    const followClock = (): void => {
      if (view.timeline.state.playing.get() && clockFrame === null) {
        clockFrame = requestAnimationFrame(function step() {
          writePlayheads();
          clockFrame = requestAnimationFrame(step);
        });
      } else if (!view.timeline.state.playing.get() && clockFrame !== null) {
        cancelAnimationFrame(clockFrame);
        clockFrame = null;
      }
    };

    const writeAll = (write: (element: HTMLElement, id: string) => void) => (): void => {
      for (const [id, { element }] of items) {
        write(element, id);
      }
    };
    const subscriptions = [
      selection.subscribe(writeAll(writeState)),
      view.timeline.state.items.subscribe(writeAll(writeGeometry)),
      view.state.layout.subscribe(writeAll(writeGeometry)),
      view.state.layout.subscribe(writeTicks),
      view.state.offset.subscribe(writeOffsets),
      view.state.viewport.subscribe(writePlayheads),
      view.state.width.subscribe(writePlayheads),
      view.timeline.state.time.subscribe(writePlayheads),
      view.timeline.state.playing.subscribe(followClock),
    ];
    writeAll(writeState)();
    writeAll(writeGeometry)();
    writeTicks();
    writeOffsets();
    writePlayheads();
    followClock();

    return () => {
      root.removeEventListener('click', onClick);
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('pointerdown', onPointerDown);
      root.removeEventListener('pointermove', onPointerMove);
      root.removeEventListener('pointerup', endDrag);
      root.removeEventListener('pointercancel', endDrag);
      root.removeEventListener('lostpointercapture', endDrag);
      if (drag) {
        root.releasePointerCapture(drag.pointerId);
      }
      sizes?.disconnect();
      sizes = null;
      if (clockFrame !== null) {
        cancelAnimationFrame(clockFrame);
      }
      visibility?.disconnect();
      visibility = null;
      // Nothing watches the lanes any more, so none of them may stay without Items.
      for (const { trackId } of lanes.values()) {
        view.setTrackOnScreen(trackId, true);
      }
      if (frame !== null) {
        cancelAnimationFrame(frame);
      }
      for (const subscription of subscriptions) {
        subscription.unsubscribe();
      }
    };
  }

  return {
    root(element) {
      activeRoot?.stop();
      const registration = { element, stop: start(element) };
      activeRoot = registration;
      return () => {
        // The cleanup of a replaced root does nothing: the replacement already stopped it.
        if (activeRoot === registration) {
          registration.stop();
          activeRoot = null;
        }
      };
    },

    lane(trackId, element) {
      const registration = { trackId };
      lanes.set(element, registration);
      if (activeRoot) {
        watchLane(element, trackId);
      }
      return () => {
        if (lanes.get(element) === registration) {
          lanes.delete(element);
          sizes?.unobserve(element);
          visibility?.unobserve(element);
          view.setTrackOnScreen(trackId, true);
        }
      };
    },

    item(id, element) {
      const replaced = items.get(id);
      if (replaced && replaced.element !== element) {
        itemIds.delete(replaced.element);
      }
      // One object per call, so a cleanup only removes the registration it made.
      const registration = { element };
      items.set(id, registration);
      itemIds.set(element, id);
      if (activeRoot) {
        writeState(element, id);
        writeGeometry(element, id);
      }
      return () => {
        if (items.get(id) === registration) {
          items.delete(id);
          itemIds.delete(element);
        }
      };
    },

    ruler(element) {
      const registration = {};
      rulers.set(element, registration);
      return () => {
        if (rulers.get(element) === registration) {
          rulers.delete(element);
        }
      };
    },

    playhead(element) {
      const registration = {};
      playheads.set(element, registration);
      if (activeRoot) {
        writePlayheads();
      }
      return () => {
        if (playheads.get(element) === registration) {
          playheads.delete(element);
        }
      };
    },

    content(element) {
      const registration = {};
      contents.set(element, registration);
      if (activeRoot) {
        writeOffset(element);
      }
      return () => {
        if (contents.get(element) === registration) {
          contents.delete(element);
        }
      };
    },

    tick(time, element) {
      const registration = { time };
      ticks.set(element, registration);
      if (activeRoot) {
        writeTick(element, time);
      }
      return () => {
        if (ticks.get(element) === registration) {
          ticks.delete(element);
        }
      };
    },
  };
}
