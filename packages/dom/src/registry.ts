import type { Target, View } from '@timelined/core';
import type { Cleanup } from './cleanup';

/** The elements that the adapter registered. A value is one registration: see `register`. */
export interface Registry {
  readonly items: Map<string, { element: HTMLElement }>;
  readonly itemIds: WeakMap<Element, string>;
  readonly lanes: Map<Element, { trackId: string | undefined }>;
  readonly ticks: Map<HTMLElement, { time: number }>;
  readonly contents: Map<HTMLElement, object>;
  readonly rulers: Map<Element, { seekOnDrag: boolean }>;
  readonly playheads: Map<HTMLElement, object>;
  readonly resizeHandles: Map<Element, { edge: 'start' | 'end' }>;
  readonly snapGuides: Map<HTMLElement, object>;
  readonly announcers: Map<HTMLElement, object>;
  /** By the track of a Navigator, with its thumb. */
  readonly navigators: Map<HTMLElement, { thumb: HTMLElement; stop: Cleanup | null }>;
  /** The Item that `firstItem` found, `null` for none, or `undefined` while it has to be found again. */
  first: { id: string; element: HTMLElement } | null | undefined;
}

export function createRegistry(): Registry {
  return {
    items: new Map(),
    itemIds: new WeakMap(),
    lanes: new Map(),
    ticks: new Map(),
    contents: new Map(),
    rulers: new Map(),
    playheads: new Map(),
    resizeHandles: new Map(),
    snapGuides: new Map(),
    announcers: new Map(),
    navigators: new Map(),
    first: undefined,
  };
}

/**
 * Native controls. A click on one inside a lane is left to the control.
 * A custom control (a `div` with a role) is not in the list: its own listener has to stop the event.
 */
export const CONTROLS =
  'button, a[href], input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false" i])';

/** The element of a node: itself, or the parent of a Text node, to which the browser sends `dragstart` of selected text. */
function elementOf(node: EventTarget | null): Element | null {
  if (node instanceof Element) {
    return node;
  }
  return node instanceof Node ? node.parentElement : null;
}

/** The closest element from `node` up to the root that is a key of `registrations`. */
function closestIn(registrations: Map<Element, object>, root: HTMLElement, node: EventTarget | null): Element | null {
  for (let element = elementOf(node); element && element !== root; element = element.parentElement) {
    if (registrations.has(element)) {
      return element;
    }
  }
  return null;
}

/** The lane that a node is in, or `null` outside every lane. */
export function laneOf(registry: Registry, root: HTMLElement, node: EventTarget | null): Element | null {
  return closestIn(registry.lanes, root, node);
}

/** What a pointer hit, as the View takes it. */
export interface Hit {
  target: Target;
  /** The element that the px of a pointer are counted from: its left edge is the left edge of the Viewport. */
  area: Element;
}

/** What a node hit, or `null` for a node outside every lane and Ruler, or inside a control. */
export function hitOf(registry: Registry, root: HTMLElement, node: EventTarget | null): Hit | null {
  const start = elementOf(node);
  const ruler = closestIn(registry.rulers, root, start);
  if (ruler) {
    return start?.closest(CONTROLS) ? null : { target: { kind: 'ruler' }, area: ruler };
  }
  const lane = laneOf(registry, root, start);
  // A ResizeHandle counts only inside an Item: its Target is the edge of that Item.
  let edge: 'start' | 'end' | undefined;
  for (let element = start; lane && element && element !== lane; ) {
    const id = registry.itemIds.get(element);
    if (id !== undefined) {
      return { target: edge ? { kind: 'itemEdge', id, edge } : { kind: 'item', id }, area: lane };
    }
    // Checked after the Item, because an Item element may be a control itself.
    if (element.matches(CONTROLS)) {
      return null;
    }
    edge ??= registry.resizeHandles.get(element)?.edge;
    element = element.parentElement;
  }
  return lane ? { target: { kind: 'empty' }, area: lane } : null;
}

/** The index of the Track whose lane is at a height of the page, or `null` when the height is over no lane. */
export function trackIndexAt(registry: Registry, view: View, clientY: number): number | null {
  for (const [lane, { trackId }] of registry.lanes) {
    const { top, bottom } = lane.getBoundingClientRect();
    if (clientY >= top && clientY < bottom) {
      const index = view.timeline.state.visibleTracks.get().findIndex(visibleTrack => visibleTrack.trackId === trackId);
      return index === -1 ? null : index;
    }
  }
  return null;
}

/** The px of a pointer from the left edge of an element, such as the area of a hit. */
export function xOf(element: Element, event: MouseEvent): number {
  return event.clientX - element.getBoundingClientRect().left;
}

/**
 * The Item that registered first and is still registered. Without a Focus its element is the stop of the Tab key. Kept
 * until the Items change it: it is asked for each Item element that is written, and each lookup leaves an iterator of
 * the Items open, which Firefox walks on every delete from them until it collects the iterator.
 */
export function firstItem(registry: Registry): { id: string; element: HTMLElement } | undefined {
  if (registry.first === undefined) {
    const first = registry.items.entries().next();
    registry.first = first.done ? null : { id: first.value[0], element: first.value[1].element };
  }
  return registry.first ?? undefined;
}
