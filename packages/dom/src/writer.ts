import type { AnyItem, View } from '@timelined/core';
import type { Cleanup } from './cleanup';
import { writeWhilePlaying } from './playing';
import type { Registry } from './registry';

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

/** Writes the state of the View and its Timeline to the registered elements. */
export interface Writer {
  item(id: string, element: HTMLElement): void;
  tick(time: number, element: HTMLElement): void;
  content(element: HTMLElement): void;
  playheads(): void;
  snapGuides(): void;
  /** Writes every registered element now, and again when what it shows changes. */
  start(): Cleanup;
}

export function createWriter(view: View, registry: Registry): Writer {
  const { timeline } = view;

  function writeState(id: string, element: HTMLElement): void {
    const selected = timeline.state.selection.get().ids.includes(id);
    setAttribute(element, 'data-selected', selected ? '' : null);
    // Without aria-selected, a cell of a grid cannot be selected.
    const selectable = timeline.getItem(id) !== undefined && timeline.getItemOptions(id).selectable;
    setAttribute(element, 'aria-selected', selectable ? String(selected) : null);
    const focusedId = timeline.state.focus.get()?.id;
    setAttribute(element, 'data-focused', focusedId === id ? '' : null);
    setAttribute(element, 'data-dragging', timeline.state.gesture.get()?.ids.includes(id) ? '' : null);
    // An Item that the Preview removes keeps its element only while it has the Focus. The app can hide it.
    setAttribute(element, 'data-removed', timeline.state.previewRemoved.get().has(id) ? '' : null);
    // One Item element is a stop of the Tab key: the one with the Focus, or else the first that registered.
    const tabStop = focusedId === undefined ? registry.items.keys().next().value === id : focusedId === id;
    setAttribute(element, 'tabindex', tabStop ? '0' : '-1');
  }

  // The Previews as a list, made once for all the Items of a pass.
  let previewList: { from: ReadonlyMap<string, AnyItem>; list: AnyItem[] } | null = null;

  /**
   * Whether a Span overlaps another Span on its Track, where the Gesture shows them: the Items of the Preview as it has
   * them, without the ones it removes, and the others where they are. Edges that only touch are no overlap.
   */
  function overlaps(id: string): boolean {
    const previews = timeline.state.previews.get();
    if (previewList?.from !== previews) {
      previewList = { from: previews, list: [...previews.values()] };
    }
    const item = previews.get(id) ?? timeline.getItem(id);
    if (item?.duration === undefined) {
      return false;
    }
    const { start, trackId } = item;
    const end = start + item.duration;
    const crosses = (other: AnyItem): boolean =>
      other.id !== id &&
      other.trackId === trackId &&
      other.duration !== undefined &&
      other.start < end &&
      other.start + other.duration > start;
    const removed = timeline.state.previewRemoved.get();
    return (
      timeline
        .queryRange(trackId, start, end)
        .some(other => !(previews.has(other.id) || removed.has(other.id)) && crosses(other)) ||
      previewList.list.some(crosses)
    );
  }

  function writeOverlap(id: string, element: HTMLElement): void {
    setAttribute(element, 'data-overlap', overlaps(id) ? '' : null);
  }

  function writeGeometry(id: string, element: HTMLElement): void {
    // An Item that only the Preview has, such as a part that a hook adds, is placed too.
    const item = timeline.getItem(id) ?? timeline.state.previews.get().get(id);
    if (item) {
      const { x, width } = view.geometry(item);
      setStyle(element, 'transform', `translateX(${x}px)`);
      if (item.duration !== undefined) {
        setStyle(element, 'width', `${width}px`);
      }
    }
  }

  function writeTick(time: number, element: HTMLElement): void {
    setStyle(element, 'transform', `translateX(${view.timeToLayoutPx(time)}px)`);
  }

  function writeOffset(element: HTMLElement): void {
    setStyle(element, 'transform', `translateX(${view.state.offset.get()}px)`);
  }

  const forItems = (write: (id: string, element: HTMLElement) => void) => (): void => {
    for (const [id, { element }] of registry.items) {
      write(id, element);
    }
  };
  const writeTicks = (): void => {
    for (const [element, { time }] of registry.ticks) {
      writeTick(time, element);
    }
  };

  const writePlayheads = (): void => {
    if (registry.playheads.size === 0) {
      return;
    }
    const x = view.timeToPx(timeline.now());
    const width = view.state.width.get();
    for (const element of registry.playheads.keys()) {
      setStyle(element, 'transform', `translateX(${x}px)`);
      setAttribute(element, 'data-hidden', x < 0 || x > width ? '' : null);
    }
  };
  const writeSnapGuides = (): void => {
    const snap = view.state.snap.get();
    for (const element of registry.snapGuides.keys()) {
      if (snap === null) {
        setAttribute(element, 'data-hidden', '');
      } else {
        setStyle(element, 'transform', `translateX(${view.timeToPx(snap.time)}px)`);
        setAttribute(element, 'data-source', snap.source);
        setAttribute(element, 'data-hidden', null);
      }
    }
  };
  const writeOffsets = (): void => {
    for (const element of registry.contents.keys()) {
      writeOffset(element);
    }
  };

  return {
    item(id, element) {
      writeState(id, element);
      writeGeometry(id, element);
      writeOverlap(id, element);
    },
    tick: writeTick,
    content: writeOffset,
    playheads: writePlayheads,
    snapGuides: writeSnapGuides,
    start() {
      const subscriptions = [
        timeline.state.selection.subscribe(forItems(writeState)),
        timeline.state.focus.subscribe(forItems(writeState)),
        timeline.state.items.subscribe(forItems(writeGeometry)),
        timeline.state.items.subscribe(forItems(writeState)),
        // The Item options, such as `selectable`, can change with an option or a Plugin.
        timeline.state.config.subscribe(forItems(writeState)),
        timeline.state.gesture.subscribe(forItems(writeState)),
        timeline.state.previewRemoved.subscribe(forItems(writeState)),
        timeline.state.previews.subscribe(forItems(writeGeometry)),
        timeline.state.items.subscribe(forItems(writeOverlap)),
        timeline.state.previews.subscribe(forItems(writeOverlap)),
        view.state.layout.subscribe(forItems(writeGeometry)),
        view.state.layout.subscribe(writeTicks),
        view.state.offset.subscribe(writeOffsets),
        view.state.viewport.subscribe(writePlayheads),
        view.state.width.subscribe(writePlayheads),
        timeline.state.time.subscribe(writePlayheads),
        writeWhilePlaying(timeline, writePlayheads),
        view.state.snap.subscribe(writeSnapGuides),
        view.state.viewport.subscribe(writeSnapGuides),
      ];
      forItems(writeState)();
      forItems(writeGeometry)();
      forItems(writeOverlap)();
      writeTicks();
      writeOffsets();
      writePlayheads();
      writeSnapGuides();
      return () => {
        for (const unsubscribe of subscriptions) {
          unsubscribe();
        }
      };
    },
  };
}
