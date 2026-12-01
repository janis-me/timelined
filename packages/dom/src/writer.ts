import type { AnyItem, Preview, Readable, View } from '@timelined/core';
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
function changedIds(next: ReadonlyMap<string, AnyItem>, previous: ReadonlyMap<string, AnyItem>): Set<string> {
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
  /** Writes every registered element now, and again when what it shows changes. */
  start(): Cleanup;
}

export function createWriter(view: View, registry: Registry): Writer {
  const { timeline } = view;

  // The ids of the Selection as a set, made once for each Selection.
  let selectedSet: { from: readonly string[]; ids: ReadonlySet<string> } | null = null;

  /**
   * What a press can do to an Item, for the cursor: a Command of a Plugin that its options allow. Every edit is made to
   * the Selection, so nothing while it is not selectable. Returns whether the options let it be selected.
   */
  function writeAbilities(id: string, element: HTMLElement): boolean {
    const item = timeline.getItem(id);
    const options = item ? timeline.getItemOptions(id) : undefined;
    const selectable = options?.selectable === true;
    const { commands } = timeline;
    setAttribute(element, 'data-selectable', selectable && 'select' in commands ? '' : null);
    setAttribute(element, 'data-movable', selectable && options.movable && 'move' in commands ? '' : null);
    const resizable = selectable && item?.duration !== undefined && 'resize' in commands ? options.resizable : 'none';
    setAttribute(element, 'data-resizable', resizable === 'none' ? null : resizable);
    return selectable;
  }

  function writeState(id: string, element: HTMLElement): void {
    const { ids } = timeline.state.selection.get();
    if (selectedSet?.from !== ids) {
      selectedSet = { from: ids, ids: new Set(ids) };
    }
    const selected = selectedSet.ids.has(id);
    setAttribute(element, 'data-selected', selected ? '' : null);
    // Without aria-selected, a cell of a grid cannot be selected.
    const selectable = writeAbilities(id, element);
    setAttribute(element, 'aria-selected', selectable ? String(selected) : null);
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

  // The Items of the Preview as a list, made once for all the Items of a pass.
  let previewList: { from: Preview | null; list: AnyItem[] } | null = null;

  /**
   * Whether a Span overlaps another Span on its Track, where the Gesture shows them: the Items of the Preview as it has
   * them, without the ones it removes, and the others where they are. Edges that only touch are no overlap.
   */
  function overlaps(id: string): boolean {
    const preview = timeline.state.preview.get();
    const { items: previews, removed } = preview ?? EMPTY_PREVIEW;
    if (previewList?.from !== preview) {
      previewList = { from: preview, list: [...previews.values()] };
    }
    const item = previews.get(id) ?? timeline.getItem(id);
    // A Span of no duration covers no time, as a Point does.
    if (!item?.duration) {
      return false;
    }
    const { start, trackId } = item;
    const end = start + item.duration;
    const crosses = (other: AnyItem): boolean =>
      other.id !== id &&
      other.trackId === trackId &&
      other.duration !== undefined &&
      other.duration > 0 &&
      other.start < end &&
      other.start + other.duration > start;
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
  const writeOverlapOn = (records: Iterable<AnyItem | undefined>): void => {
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
  // A Ruler that a press can seek on, for the cursor.
  const writeRulers = (): void => {
    const seekable = 'seek' in timeline.commands;
    for (const element of registry.rulers.keys()) {
      setAttribute(element, 'data-seekable', seekable ? '' : null);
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
        // The Item options, such as `selectable`, can change with an option or a Plugin.
        timeline.state.config.subscribe(() => forItems(writeState)),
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
        view.state.snap.subscribe(writeSnapGuides),
        view.state.viewport.subscribe(writeSnapGuides),
      ];
      forItems(writeState);
      forItems(writeGeometry);
      forItems(writeOverlap);
      writeTicks();
      writeOffsets();
      writePlayheads();
      writeSnapGuides();
      writeRulers();
      return combine(subscriptions);
    },
  };
}
