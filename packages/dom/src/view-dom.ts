import type { Target, View } from '@timelined/core';

export type Cleanup = () => void;

/** The registration functions of one View. The adapter creates the elements, this object reads and writes them. */
export interface ViewDom {
  /** Receives input and starts everything. Until it registers, nothing listens and nothing is written. */
  root(element: HTMLElement): Cleanup;
  /** Holds the Items of one Track. Only input inside a lane reaches the Timeline. */
  trackLane(element: HTMLElement): Cleanup;
  item(id: string, element: HTMLElement): Cleanup;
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

export function createViewDom(view: View): ViewDom {
  const { selection } = view.timeline.state;
  const items = new Map<string, { element: HTMLElement }>();
  const itemIds = new WeakMap<Element, string>();
  const lanes = new WeakSet<Element>();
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

  /** What a node inside a registered lane hit, or `null` for a node outside every lane or inside a control. */
  function targetOf(root: HTMLElement, node: EventTarget | null): Target | null {
    let itemId: string | undefined;
    for (
      let element = node instanceof Element ? node : null;
      element && element !== root;
      element = element.parentElement
    ) {
      itemId ??= itemIds.get(element);
      if (lanes.has(element)) {
        return itemId === undefined ? { kind: 'empty' } : { kind: 'item', id: itemId };
      }
      // An Item element may be a control itself.
      if (itemId === undefined && element.matches(CONTROLS)) {
        return null;
      }
    }
    return null;
  }

  function start(root: HTMLElement): Cleanup {
    const onClick = (event: MouseEvent): void => {
      const target = targetOf(root, event.target);
      if (target) {
        view.input({ type: 'click', target });
      }
    };
    root.addEventListener('click', onClick);

    const writeAll = (write: (element: HTMLElement, id: string) => void) => (): void => {
      for (const [id, { element }] of items) {
        write(element, id);
      }
    };
    const subscriptions = [
      selection.subscribe(writeAll(writeState)),
      view.timeline.state.items.subscribe(writeAll(writeGeometry)),
      view.state.viewport.subscribe(writeAll(writeGeometry)),
    ];
    writeAll(writeState)();
    writeAll(writeGeometry)();

    return () => {
      root.removeEventListener('click', onClick);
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

    trackLane(element) {
      lanes.add(element);
      return () => {
        lanes.delete(element);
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
  };
}
