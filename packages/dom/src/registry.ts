import type { Target } from '@timelined/core';

/** The elements that the adapter registered. A value is one registration: see `register`. */
export interface Registry {
  readonly items: Map<string, { element: HTMLElement }>;
  readonly itemIds: WeakMap<Element, string>;
  readonly lanes: Map<Element, { trackId: string | undefined }>;
  readonly ticks: Map<HTMLElement, { time: number }>;
  readonly contents: Map<HTMLElement, object>;
}

export function createRegistry(): Registry {
  return { items: new Map(), itemIds: new WeakMap(), lanes: new Map(), ticks: new Map(), contents: new Map() };
}

/**
 * Native controls. A click on one inside a lane is left to the control.
 * A custom control (a `div` with a role) is not in the list: its own listener has to stop the event.
 */
const CONTROLS =
  'button, a[href], input, select, textarea, label, summary, [contenteditable]:not([contenteditable="false" i])';

/** The closest element from `node` up to the root that is a key of `registrations`. */
function closestIn(registrations: Map<Element, object>, root: HTMLElement, node: EventTarget | null): Element | null {
  for (
    let element = node instanceof Element ? node : null;
    element && element !== root;
    element = element.parentElement
  ) {
    if (registrations.has(element)) {
      return element;
    }
  }
  return null;
}

export function laneOf(registry: Registry, root: HTMLElement, node: EventTarget | null): Element | null {
  return closestIn(registry.lanes, root, node);
}

/** What a node inside a registered lane hit, or `null` for a node outside every lane or inside a control. */
export function targetOf(registry: Registry, root: HTMLElement, node: EventTarget | null): Target | null {
  const lane = laneOf(registry, root, node);
  for (let element = node instanceof Element ? node : null; lane && element && element !== lane; ) {
    const id = registry.itemIds.get(element);
    if (id !== undefined) {
      return { kind: 'item', id };
    }
    // Checked after the Item, because an Item element may be a control itself.
    if (element.matches(CONTROLS)) {
      return null;
    }
    element = element.parentElement;
  }
  return lane ? { kind: 'empty' } : null;
}
