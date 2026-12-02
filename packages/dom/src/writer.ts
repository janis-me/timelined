import type { Item, Preview, Readable, TimelineInstance, View } from '@timelined/core';
import { type Cleanup, combine } from './cleanup';
import { writeWhilePlaying } from './playing';
import { firstItem, type Registry } from './registry';

const EMPTY_PREVIEW: Pick<Preview, 'items' | 'removed'> = { items: new Map(), removed: new Set() };

function setAttribute(element: Element, name: string, value: string | null): void {
  if (element.getAttribute(name) === value) {
    return;
  }
  if (value === null) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value);
  }
}

/** Listens to a value with the one it had before, so a write can find what changed. */
function withPrevious<T>(readable: Readable<T>, listener: (next: T, previous: T) => void): () => void {
  let previous = readable.get();
  return readable.subscribe(next => {
    const before = previous;
    previous = next;
    listener(next, before);
  });
}

/** The ids whose records differ between two maps of Items, with the ones that only one of them has. */
function changedIds(next: ReadonlyMap<string, Item>, previous: ReadonlyMap<string, Item>): Set<string> {
  const ids = new Set<string>();
  for (const [id, item] of next) {
    if (previous.get(id) !== item) {
      ids.add(id);
    }
  }
  for (const id of previous.keys()) {
    if (!next.has(id)) {
      ids.add(id);
    }
  }
  return ids;
}

function setStyle(element: HTMLElement, name: 'transform' | 'width', value: string): void {
  if (element.style[name] !== value) {
    element.style[name] = value;
  }
}

/**
 * Writes `aria-multiselectable` on the root while a Plugin brings the select Command, which can select several Items,
 * and takes it away when the cleanup runs.
 */
export function writeRoot(root: HTMLElement, timeline: TimelineInstance): Cleanup {
  const write = (): void => setAttribute(root, 'aria-multiselectable', 'select' in timeline.commands ? 'true' : null);
  write();
  const stop = timeline.state.config.subscribe(write);
  return () => {
    stop();
    root.removeAttribute('aria-multiselectable');
  };
}

/** Writes the state of the View and its Timeline to the registered elements. */
export interface Writer {
  /** Writes the state, the place and the overlap of an Item element now. */
  item(id: string, element: HTMLElement): void;
  /** Writes the place of a tick now. */
  tick(time: number, element: HTMLElement): void;
  /** Writes the pan offset to a content element now. */
  content(element: HTMLElement): void;
  /** Writes every registered Playhead now. */
  playheads(): void;
  /** Writes every registered snap guide now. */
  snapGuides(): void;
  /** Writes every registered Ruler now. */
  rulers(): void;
  /** Writes every registered Navigator now. */
  navigators(): void;
  /** Writes every registered element now, and again when what it shows changes. */
  start(): Cleanup;
}

export function createWriter(view: View, registry: Registry): Writer {
  const { timeline } = view;

  // The ids of the Selection as a set, made once for each Selection.
  let selectedSet: { from: readonly string[]; ids: ReadonlySet<string> } | null = null;

  // The names of the attributes of the Plugins that each element has, so a name that a Plugin no longer gives goes.
  const pluginAttributes = new WeakMap<Element, ReadonlySet<string>>();

  /** Writes the attributes that the Plugins give an Item. An Item that is gone, or only in the Preview, has none. */
  function writePluginAttributes(id: string, element: HTMLElement): void {
    const attributes = timeline.getItem(id) ? timeline.getItemAttributes(id) : {};
    for (const name of pluginAttributes.get(element) ?? []) {
      if (!(name in attributes)) {
        setAttribute(element, name, null);
      }
    }
    for (const [name, value] of Object.entries(attributes)) {
      setAttribute(element, name, value);
    }
    pluginAttributes.set(element, new Set(Object.keys(attributes)));
  }

  function writeState(id: string, element: HTMLElement): void {
    const { ids } = timeline.state.selection.get();
    if (selectedSet?.from !== ids) {
      selectedSet = { from: ids, ids: new Set(ids) };
    }
    const selected = selectedSet.ids.has(id);
    setAttribute(element, 'data-selected', selected ? '' : null);
    writePluginAttributes(id, element);
    const focusedId = timeline.state.focus.get()?.id;
    setAttribute(element, 'data-focused', focusedId === id ? '' : null);
    // An Item of the Preview, of a drag, a grab or the app.
    setAttribute(element, 'data-dragging', timeline.state.preview.get()?.ids.includes(id) ? '' : null);
    // An Item that the Preview removes keeps its element only while it has the Focus. The app can hide it.
    setAttribute(element, 'data-removed', timeline.state.preview.get()?.removed.has(id) ? '' : null);
    // One Item element is a stop of the Tab key: the one with the Focus, or else the first that registered.
    const tabStop = focusedId === undefined ? firstItem(registry)?.id === id : focusedId === id;
    setAttribute(element, 'tabindex', tabStop ? '0' : '-1');
  }

  function writeOverlap(id: string, element: HTMLElement): void {
    setAttribute(element, 'data-overlap', timeline.isOverlapping(id) ? '' : null);
  }

  function writeGeometry(id: string, element: HTMLElement): void {
    // An Item that only the Preview has, such as a part that a hook adds, is placed too.
    const item = timeline.getItem(id) ?? timeline.state.preview.get()?.items.get(id);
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

  const forItems = (write: (id: string, element: HTMLElement) => void): void => {
    for (const [id, { element }] of registry.items) {
      write(id, element);
    }
  };
  const forIds = (write: (id: string, element: HTMLElement) => void, ids: Iterable<string>): void => {
    for (const id of new Set(ids)) {
      const entry = registry.items.get(id);
      if (entry) {
        write(id, entry.element);
      }
    }
  };
  /**
   * The overlap of every registered Item on a Track that one of these records was or is on, and of the records
   * themselves, so an Item that is gone while its element is still registered loses it.
   */
  const writeOverlapOn = (records: Iterable<Item | undefined>): void => {
    const tracks = new Set<string | undefined>();
    const ids = new Set<string>();
    for (const record of records) {
      if (record) {
        tracks.add(record.trackId);
        ids.add(record.id);
      }
    }
    if (tracks.size === 0) {
      return;
    }
    const previews = timeline.state.preview.get()?.items;
    for (const [id, { element }] of registry.items) {
      const item = timeline.getItem(id);
      const shown = previews?.get(id) ?? item;
      if (ids.has(id) || (item && tracks.has(item.trackId)) || (shown && tracks.has(shown.trackId))) {
        writeOverlap(id, element);
      }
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
    const snap = timeline.state.preview.get()?.snap;
    for (const element of registry.snapGuides.keys()) {
      // Without the source of the last snap, so CSS that shows the guide for one source does not show it hidden.
      if (snap === undefined) {
        setAttribute(element, 'data-hidden', '');
        setAttribute(element, 'data-source', null);
      } else {
        setStyle(element, 'transform', `translateX(${view.timeToPx(snap.time)}px)`);
        setAttribute(element, 'data-source', snap.source);
        setAttribute(element, 'data-hidden', null);
      }
    }
  };
  // A Ruler that a press can seek on, for the cursor.
  const writeRulers = (): void => {
    const seekable = 'seek' in timeline.commands;
    for (const element of registry.rulers.keys()) {
      setAttribute(element, 'data-seekable', seekable ? '' : null);
    }
  };
  // The thumb in percent of its track, so no width is measured: `transform` moves it by its own width.
  const writeNavigators = (): void => {
    const extent = view.state.extent.get();
    for (const [track, { thumb }] of registry.navigators) {
      if (extent === null) {
        setAttribute(thumb, 'data-hidden', '');
        continue;
      }
      const { start, zoom } = view.state.viewport.get();
      const visible = view.state.width.get() / zoom;
      setStyle(thumb, 'width', `${(visible / (extent.end - extent.start)) * 100}%`);
      setStyle(thumb, 'transform', `translateX(${((start - extent.start) / visible) * 100}%)`);
      setAttribute(thumb, 'data-hidden', null);
      // How far the View is through the extent, from 0 at its start to 100 where the View shows its end.
      const room = extent.end - extent.start - visible;
      const value = room > 0 ? Math.round(Math.min(Math.max((start - extent.start) / room, 0), 1) * 100) : 0;
      setAttribute(track, 'aria-valuenow', String(value));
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
    rulers: writeRulers,
    navigators: writeNavigators,
    start() {
      const subscriptions = [
        // Each write goes to the elements whose state changed, not to every registered element.
        withPrevious(timeline.state.selection, (next, previous) => {
          const before = new Set(previous.ids);
          const after = new Set(next.ids);
          forIds(writeState, [...next.ids.filter(id => !before.has(id)), ...previous.ids.filter(id => !after.has(id))]);
        }),
        withPrevious(timeline.state.focus, (next, previous) => {
          // A Focus that comes or goes moves the Tab stop to or from the first registered Item.
          const first = next && previous ? undefined : firstItem(registry);
          forIds(writeState, [
            ...(next ? [next.id] : []),
            ...(previous ? [previous.id] : []),
            ...(first ? [first.id] : []),
          ]);
        }),
        withPrevious(timeline.state.items, (next, previous) => {
          const ids = changedIds(next, previous);
          forIds(writeGeometry, ids);
          forIds(writeState, ids);
          writeOverlapOn([...ids].flatMap(id => [previous.get(id), next.get(id)]));
        }),
        // What the Plugins give an Item can change with the Plugins and with the options of a Track.
        timeline.state.config.subscribe(() => forItems(writeState)),
        timeline.state.tracks.subscribe(() => forItems(writeState)),
        // Whether a Ruler seeks depends on the Plugins too.
        timeline.state.config.subscribe(writeRulers),
        withPrevious(timeline.state.preview, (next, previous) => {
          const { items: nextItems, removed: nextRemoved } = next ?? EMPTY_PREVIEW;
          const { items: previousItems, removed: previousRemoved } = previous ?? EMPTY_PREVIEW;
          const removed = [...nextRemoved, ...previousRemoved];
          forIds(writeState, [...removed, ...(next?.ids ?? []), ...(previous?.ids ?? [])]);
          const ids = [...nextItems.keys(), ...previousItems.keys()];
          forIds(writeGeometry, ids);
          writeOverlapOn([
            ...nextItems.values(),
            ...previousItems.values(),
            ...[...ids, ...removed].map(id => timeline.getItem(id)),
          ]);
        }),
        view.state.layout.subscribe(() => forItems(writeGeometry)),
        view.state.layout.subscribe(writeTicks),
        view.state.offset.subscribe(writeOffsets),
        view.state.viewport.subscribe(writePlayheads),
        view.state.width.subscribe(writePlayheads),
        timeline.state.time.subscribe(writePlayheads),
        writeWhilePlaying(timeline, writePlayheads),
        timeline.state.preview.subscribe(writeSnapGuides),
        view.state.viewport.subscribe(writeSnapGuides),
        view.state.extent.subscribe(writeNavigators),
      ];
      forItems(writeState);
      forItems(writeGeometry);
      forItems(writeOverlap);
      writeTicks();
      writeOffsets();
      writePlayheads();
      writeSnapGuides();
      writeRulers();
      writeNavigators();
      return combine(subscriptions);
    },
  };
}
